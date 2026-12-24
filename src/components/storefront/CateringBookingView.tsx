import React, { useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  ArrowRight,
  Award,
  Building2,
  Cake,
  Calendar,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Cloud,
  Crown,
  Download,
  Droplets,
  Eye,
  Flame,
  Flower2,
  Gift,
  Heart,
  Layers,
  Lightbulb,
  Lock,
  MessageCircle,
  Palette,
  PauseCircle,
  Phone,
  Search,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Star,
  Truck,
  UserCheck,
  Users,
  Utensils,
  Wind,
  Zap,
} from 'lucide-react';
import {
  BulkInquiry,
  BulkPackage,
  CateringFoodMenuCategory,
  CateringInfraCategory,
  CateringOccasionRate,
  CateringPartnerBrand,
  CateringPricingConfig,
  CateringTeam,
  CateringTeamIcon,
  CateringTradition,
  CateringTraditionConfig,
  EventOrganiserProfile,
  FoodExhibitionConfig,
  MasterChefProfile,
  MenuItem,
  StorefrontServiceConfig,
  StoreSettings,
} from '../../types/oms';
import {
  BulkPrefillState,
  CustomerProfile,
  LOCAL_AREAS,
  STORE_LOCATION,
} from '../../types/storefront';
import {
  evaluateDateTeamAvailability,
  findNextAvailableCateringDate,
  pickBestTeamForBooking,
} from '../../utils/cateringCapacity';
import {
  CATERING_INFRA_CATEGORY_META,
  CATERING_TRADITIONS,
  DEFAULT_ADVANCE_PAYMENT_MODES,
  DEFAULT_CATERING_INFRA_CATALOG,
  DEFAULT_DIETARY_OPTIONS,
  DEFAULT_GUEST_PRESETS,
  DEFAULT_SERVICE_AREAS,
  DEFAULT_VENUE_TYPES,
  calculateCateringEstimate,
  getGuestTierLabel,
  matchReadyPackagePreset,
  resolveBhojanCategories,
  resolveBhojanFoodMenu,
} from '../../utils/cateringPricing';
import {
  downloadCateringEstimatePdf,
  preloadCateringPdfLogo,
} from '../../utils/cateringPdfEngine';
import { OptimizedImage } from '../OptimizedImage';
import { OccasionDetailModal, TraditionDetailModal } from './OccasionDetailModal';
import { OwnedEquipmentShowcase } from './OwnedEquipmentShowcase';
import { PartnerVenuesShowcase } from './PartnerVenuesShowcase';
import {
  SpecialistModalSubject,
  SpecialistProfileModal,
} from './SpecialistProfileModal';

interface CateringBookingViewProps {
  config: FoodExhibitionConfig;
  cateringPricing: CateringPricingConfig;
  cateringTeams: CateringTeam[];
  bulkInquiries: BulkInquiry[];
  bulkPackages: BulkPackage[];
  menuItems: MenuItem[];
  partnerBrands: CateringPartnerBrand[];
  masterChefs: MasterChefProfile[];
  eventOrganisers: EventOrganiserProfile[];
  profile: CustomerProfile;
  settings: StoreSettings;
  prefill?: BulkPrefillState | null;
  isServicePaused?: boolean;
  servicePauseMessage?: string;
  activeServiceControl?: StorefrontServiceConfig;
  onSubmitCateringBooking: (
    inquiry: Omit<BulkInquiry, 'id' | 'createdAt' | 'status'>
  ) => string;
  onNotify?: (msg: string) => void;
  onOpenFoodExhibition: () => void;
  onOpenCakeStudio?: () => void;
  onOpenDecorGifts?: (tab?: 'decor' | 'gifts') => void;
}

function renderTeamIcon(icon: CateringTeamIcon, className = 'w-4 h-4') {
  switch (icon) {
    case 'crown':
      return <Crown className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'chef':
      return <ChefHat className={className} />;
    case 'truck':
      return <Truck className={className} />;
    case 'award':
      return <Award className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

function renderInfraIcon(iconKey?: string, className = 'w-4 h-4') {
  switch (iconKey) {
    case 'flower':
      return <Flower2 className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'armchair':
      return <Armchair className={className} />;
    case 'award':
      return <Award className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'lightbulb':
      return <Lightbulb className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'cloud':
      return <Cloud className={className} />;
    case 'wind':
      return <Wind className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'droplets':
      return <Droplets className={className} />;
    case 'camera':
      return <Camera className={className} />;
    case 'palette':
      return <Palette className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

const LUXURY_MONTHS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

function formatLuxuryEventDate(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return dateStr;
  const year = m[1];
  const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  const day = m[3];
  return `${day} ${LUXURY_MONTHS[monthIdx]}, ${year}`;
}

export function CateringBookingView({
  config,
  cateringPricing,
  cateringTeams,
  bulkInquiries,
  bulkPackages,
  menuItems,
  partnerBrands,
  masterChefs,
  eventOrganisers,
  profile,
  settings,
  prefill,
  isServicePaused = false,
  servicePauseMessage,
  activeServiceControl,
  onSubmitCateringBooking,
  onNotify,
  onOpenFoodExhibition,
  onOpenCakeStudio,
  onOpenDecorGifts,
}: CateringBookingViewProps) {
  const activePartners = useMemo(() => partnerBrands.filter((p) => p.active), [partnerBrands]);
  const activeChefs = useMemo(
    () => masterChefs.filter((c) => c.active && c.availableForCatering),
    [masterChefs]
  );
  const activeOrganisers = useMemo(
    () => eventOrganisers.filter((o) => o.active),
    [eventOrganisers]
  );

  const activeOccasions = useMemo(
    () => cateringPricing.occasions.filter((o) => o.active),
    [cateringPricing]
  );
  const activeTraditions = useMemo(
    () =>
      (Array.isArray(cateringPricing.traditions) && cateringPricing.traditions.length > 0
        ? cateringPricing.traditions
        : CATERING_TRADITIONS
      ).filter((t) => t.active !== false),
    [cateringPricing]
  );
  const activeCounters = useMemo(
    () => cateringPricing.liveCounters.filter((c) => c.active),
    [cateringPricing]
  );
  const activeDecorOptions = useMemo(
    () => cateringPricing.decorAddons.filter((d) => d.active),
    [cateringPricing]
  );
  const activeServingStyles = useMemo(
    () => cateringPricing.servingStyles.filter((s) => s.active),
    [cateringPricing]
  );
  const activeInfraCatalog = useMemo(
    () =>
      (Array.isArray(cateringPricing.infraCatalog) && cateringPricing.infraCatalog.length > 0
        ? cateringPricing.infraCatalog
        : DEFAULT_CATERING_INFRA_CATALOG
      ).filter((item) => item.active),
    [cateringPricing]
  );
  const allFoodCategories = useMemo(
    () => resolveBhojanCategories(cateringPricing.customFoodCategories),
    [cateringPricing.customFoodCategories]
  );
  const activeFoodMenu = useMemo(
    () => resolveBhojanFoodMenu(cateringPricing.foodMenu).filter((item) => item.active),
    [cateringPricing.foodMenu]
  );

  // Admin-managed Step 01 / 02 / 04 dropdown & quick lists
  const serviceAreaOptions = useMemo(
    () =>
      Array.isArray(cateringPricing.serviceAreas) && cateringPricing.serviceAreas.length > 0
        ? cateringPricing.serviceAreas
        : DEFAULT_SERVICE_AREAS,
    [cateringPricing.serviceAreas]
  );
  const venueTypeOptions = useMemo(
    () =>
      Array.isArray(cateringPricing.venueTypes) && cateringPricing.venueTypes.length > 0
        ? cateringPricing.venueTypes
        : DEFAULT_VENUE_TYPES,
    [cateringPricing.venueTypes]
  );
  const guestPresetOptions = useMemo(
    () =>
      Array.isArray(cateringPricing.guestPresets) && cateringPricing.guestPresets.length > 0
        ? cateringPricing.guestPresets
        : DEFAULT_GUEST_PRESETS,
    [cateringPricing.guestPresets]
  );
  const dietaryOptionList = useMemo(
    () =>
      Array.isArray(cateringPricing.dietaryOptions) && cateringPricing.dietaryOptions.length > 0
        ? cateringPricing.dietaryOptions
        : DEFAULT_DIETARY_OPTIONS,
    [cateringPricing.dietaryOptions]
  );
  const advancePaymentModeOptions = useMemo(
    () =>
      Array.isArray(cateringPricing.advancePaymentModes) &&
      cateringPricing.advancePaymentModes.length > 0
        ? cateringPricing.advancePaymentModes
        : DEFAULT_ADVANCE_PAYMENT_MODES,
    [cateringPricing.advancePaymentModes]
  );

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Step 1: Event basics
  const [eventType, setEventType] = useState(
    prefill?.eventType || activeOccasions[0]?.label || 'Wedding / Shaadi'
  );
  const [religionTradition, setReligionTradition] =
    useState<CateringTradition>('Hindu Tradition');
  const [inspectedOccasion, setInspectedOccasion] = useState<CateringOccasionRate | null>(null);
  const [inspectedTradition, setInspectedTradition] = useState<CateringTraditionConfig | null>(null);
  const [customTraditionNote, setCustomTraditionNote] = useState('');
  const [guestCount, setGuestCount] = useState<number>(350);
  const [guestInputText, setGuestInputText] = useState<string>('350');
  const [eventDate, setEventDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [eventTime, setEventTime] = useState('19:00');
  const [venue, setVenue] = useState(() => {
    if (prefill?.selectedVenueName) {
      return prefill.selectedHallName
        ? `${prefill.selectedVenueName} — ${prefill.selectedHallName}${prefill.selectedVenueAddress ? `, ${prefill.selectedVenueAddress}` : ''}`
        : `${prefill.selectedVenueName}${prefill.selectedVenueAddress ? ` — ${prefill.selectedVenueAddress}` : ''}`;
    }
    return '';
  });
  const [cityArea, setCityArea] = useState<string>(profile.locality || LOCAL_AREAS[0]);
  const [venueType, setVenueType] =
    useState<NonNullable<BulkInquiry['venueType']>>(() => {
      if (prefill?.selectedVenueType) {
        const match = venueTypeOptions.find(
          (vt) =>
            vt.toLowerCase().includes(prefill.selectedVenueType!.toLowerCase()) ||
            prefill.selectedVenueType!.toLowerCase().includes(vt.toLowerCase())
        );
        if (match) return match as NonNullable<BulkInquiry['venueType']>;
        if (prefill.selectedVenueType.toLowerCase().includes('lawn')) {
          return 'Outdoor Lawn' as NonNullable<BulkInquiry['venueType']>;
        }
      }
      return 'Banquet Hall';
    });
  const [selectedPartnerHall, setSelectedPartnerHall] = useState<{
    venueId: string;
    venueName: string;
    venueAddress?: string;
    hallId?: string;
    hallName?: string;
    rentalInr?: number;
    seating?: number;
    floating?: number;
    areaSqFt?: number;
    indoorOutdoor?: string;
  } | null>(() =>
    prefill?.selectedVenueId && prefill?.selectedVenueName
      ? {
          venueId: prefill.selectedVenueId,
          venueName: prefill.selectedVenueName,
          venueAddress: prefill.selectedVenueAddress,
          hallId: prefill.selectedHallId,
          hallName: prefill.selectedHallName,
          rentalInr: prefill.selectedHallRentalInr,
          seating: prefill.selectedHallSeating,
          floating: prefill.selectedHallFloating,
          areaSqFt: prefill.selectedHallAreaSqFt,
          indoorOutdoor: prefill.selectedHallIndoorOutdoor,
        }
      : null
  );
  const [appliedPackage, setAppliedPackage] = useState<BulkPackage | null>(null);
  const [preferredTeamId, setPreferredTeamId] = useState<string>('');

  // Step 2: Counters, Dishes & Dietary
  const [selectedCounters, setSelectedCounters] = useState<string[]>([
    'Live Artisanal Gelato Cart',
    'Fresh Belgian Waffle Station',
  ]);
  const [selectedDishes, setSelectedDishes] = useState<string[]>([]);
  const [selectedFoodMenu, setSelectedFoodMenu] = useState<string[]>([
    'Fresh Nimbu Masala Shikanji',
    'Paneer Butter Masala',
    'Dal Makhani (Slow Cooked)',
    'Butter Naan',
    'Jeera Pulao',
    'Hot Gulab Jamun',
  ]);
  const [foodMenuCat, setFoodMenuCat] = useState<'all' | CateringFoodMenuCategory>('all');
  const [foodMenuSearch, setFoodMenuSearch] = useState('');
  const [foodDietFilter, setFoodDietFilter] = useState<'all' | 'veg' | 'non-veg' | 'jain'>('all');
  const [foodVisibleLimit, setFoodVisibleLimit] = useState(40);
  const [dietaryPrefs, setDietaryPrefs] = useState<string[]>(['100% Pure Veg', 'Eggless Only']);

  // Step 3: Styling, Gate-to-Stage Infra & Specialists
  const [servingStyle, setServingStyle] =
    useState<NonNullable<BulkInquiry['servingStyle']>>('Live Counter Service');
  const [selectedDecor, setSelectedDecor] = useState<string[]>([
    'Candlelit & Floral Pavilion Backdrop',
  ]);
  const [activeInfraCat, setActiveInfraCat] = useState<CateringInfraCategory>('entry-gate');
  const [selectedInfraIds, setSelectedInfraIds] = useState<string[]>([]);
  const [selectedPartnerBrand, setSelectedPartnerBrand] = useState<string>(
    prefill?.partnerBrand || ''
  );
  const [selectedMasterChef, setSelectedMasterChef] = useState<string>(prefill?.masterChef || '');
  const [selectedEventOrganiser, setSelectedEventOrganiser] = useState<string>(
    prefill?.eventOrganiser || ''
  );
  const [inspectedSpecialist, setInspectedSpecialist] = useState<SpecialistModalSubject | null>(
    null
  );
  const [staffRequired, setStaffRequired] = useState(true);
  const [dryIceBackup, setDryIceBackup] = useState(true);

  // Step 4: Host contact, Advance Lock & Safe-Zone Policy
  const [contactName, setContactName] = useState(profile.name || '');
  const [contactPhone, setContactPhone] = useState(profile.phone || '');
  const [customerEmail, setCustomerEmail] = useState(profile.email || '');
  const [notes, setNotes] = useState(
    prefill?.packageTitle ? `Interested in setup inspired by: ${prefill.packageTitle}` : ''
  );
  const [advancePaymentMode, setAdvancePaymentMode] = useState<
    NonNullable<BulkInquiry['advancePaymentMode']>
  >('UPI Advance Lock');
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [lastSubmittedInquiry, setLastSubmittedInquiry] = useState<BulkInquiry | null>(null);
  const [submittedRef, setSubmittedRef] = useState<{
    id: string;
    total: number;
    advance: number;
    perGuest: number;
    eventType: string;
    eventDate: string;
    guestCount: number;
    tradition?: string;
    infraCount?: number;
    foodMenuCount?: number;
    advanceMode?: string;
    teamName?: string;
    teamStrength?: number;
  } | null>(null);

  useEffect(() => {
    preloadCateringPdfLogo(settings.theme?.brandLogoUrl);
  }, [settings.theme?.brandLogoUrl]);

  // Sync newly prefilled Partner Venue & Hall when navigating from the Landing Page
  useEffect(() => {
    if (!prefill?.selectedVenueId || !prefill?.selectedVenueName) return;
    setSelectedPartnerHall({
      venueId: prefill.selectedVenueId,
      venueName: prefill.selectedVenueName,
      venueAddress: prefill.selectedVenueAddress,
      hallId: prefill.selectedHallId,
      hallName: prefill.selectedHallName,
      rentalInr: prefill.selectedHallRentalInr,
      seating: prefill.selectedHallSeating,
      floating: prefill.selectedHallFloating,
      areaSqFt: prefill.selectedHallAreaSqFt,
      indoorOutdoor: prefill.selectedHallIndoorOutdoor,
    });
    const label = prefill.selectedHallName
      ? `${prefill.selectedVenueName} — ${prefill.selectedHallName}${prefill.selectedVenueAddress ? `, ${prefill.selectedVenueAddress}` : ''}`
      : `${prefill.selectedVenueName}${prefill.selectedVenueAddress ? ` — ${prefill.selectedVenueAddress}` : ''}`;
    setVenue(label);
    if (prefill.selectedVenueType) {
      const match = venueTypeOptions.find(
        (vt) =>
          vt.toLowerCase().includes(prefill.selectedVenueType!.toLowerCase()) ||
          prefill.selectedVenueType!.toLowerCase().includes(vt.toLowerCase())
      );
      if (match) {
        setVenueType(match as NonNullable<BulkInquiry['venueType']>);
      } else if (prefill.selectedVenueType.toLowerCase().includes('lawn')) {
        setVenueType('Outdoor Lawn' as NonNullable<BulkInquiry['venueType']>);
      }
    }
  }, [
    prefill?.selectedVenueId,
    prefill?.selectedVenueName,
    prefill?.selectedVenueAddress,
    prefill?.selectedVenueType,
    prefill?.selectedHallId,
    prefill?.selectedHallName,
    prefill?.selectedHallRentalInr,
    prefill?.selectedHallSeating,
    prefill?.selectedHallFloating,
    prefill?.selectedHallAreaSqFt,
    prefill?.selectedHallIndoorOutdoor,
    venueTypeOptions,
  ]);

  // Keep selections valid when Admin toggles occasions/counters/decor
  useEffect(() => {
    if (activeOccasions.length > 0 && !activeOccasions.some((o) => o.label === eventType)) {
      setEventType(activeOccasions[0].label);
    }
  }, [activeOccasions, eventType]);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.eventType) setEventType(prefill.eventType);
    if (prefill.partnerBrand) setSelectedPartnerBrand(prefill.partnerBrand);
    if (prefill.masterChef) setSelectedMasterChef(prefill.masterChef);
    if (prefill.eventOrganiser) setSelectedEventOrganiser(prefill.eventOrganiser);
    if (prefill.packageTitle) {
      setNotes(`Requested package / reference: ${prefill.packageTitle}`);
    }
  }, [prefill]);

  const activeSelectedCounters = useMemo(
    () => selectedCounters.filter((name) => activeCounters.some((c) => c.name === name)),
    [selectedCounters, activeCounters]
  );

  const activeSelectedDecor = useMemo(
    () => selectedDecor.filter((name) => activeDecorOptions.some((d) => d.name === name)),
    [selectedDecor, activeDecorOptions]
  );

  const activeSelectedInfraIds = useMemo(
    () => selectedInfraIds.filter((id) => activeInfraCatalog.some((i) => i.id === id)),
    [selectedInfraIds, activeInfraCatalog]
  );

  const selectedInfraItems = useMemo(
    () => activeInfraCatalog.filter((item) => activeSelectedInfraIds.includes(item.id)),
    [activeInfraCatalog, activeSelectedInfraIds]
  );

  const activeSelectedFoodMenu = useMemo(
    () => selectedFoodMenu.filter((name) => activeFoodMenu.some((f) => f.name === name)),
    [selectedFoodMenu, activeFoodMenu]
  );

  const visibleFoodMenuItems = useMemo(() => {
    const q = foodMenuSearch.trim().toLowerCase();
    return activeFoodMenu.filter((item) => {
      const catMatch = foodMenuCat === 'all' || item.category === foodMenuCat;
      if (!catMatch) return false;
      const isVegDish = item.isVeg !== false;
      if (foodDietFilter === 'veg' && !isVegDish) return false;
      if (foodDietFilter === 'non-veg' && isVegDish) return false;
      if (foodDietFilter === 'jain' && !(isVegDish && item.isJainFriendly)) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.desc || '').toLowerCase().includes(q)
      );
    });
  }, [activeFoodMenu, foodMenuCat, foodDietFilter, foodMenuSearch]);

  const selectedPartnerObj = useMemo(
    () => activePartners.find((p) => p.brandName === selectedPartnerBrand) || null,
    [activePartners, selectedPartnerBrand]
  );
  const selectedChefObj = useMemo(
    () => activeChefs.find((c) => c.name === selectedMasterChef) || null,
    [activeChefs, selectedMasterChef]
  );
  const selectedOrganiserObj = useMemo(
    () => activeOrganisers.find((o) => o.name === selectedEventOrganiser) || null,
    [activeOrganisers, selectedEventOrganiser]
  );

  const partnerBrandFee = Math.max(0, Math.round(selectedPartnerObj?.bookingFee || 0));
  const masterChefFee = Math.max(0, Math.round(selectedChefObj?.bookingFee || 0));
  const eventOrganiserFee = Math.max(0, Math.round(selectedOrganiserObj?.bookingFee || 0));
  const specialistsFeeCost = partnerBrandFee + masterChefFee + eventOrganiserFee;

  const toggleInList = (
    value: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  // Transparent real-time pricing calculation synced with Admin CateringPricingConfig
  const pricing = useMemo(
    () =>
      calculateCateringEstimate(
        {
          eventType,
          guestCount,
          servingStyle,
          selectedCounters: activeSelectedCounters,
          selectedDecor: activeSelectedDecor,
          selectedInfraIds: activeSelectedInfraIds,
          selectedDishesCount: selectedDishes.length,
          selectedFoodMenuNames: activeSelectedFoodMenu,
          specialistsFeeCost,
          staffRequired,
          dryIceBackup,
        },
        cateringPricing
      ),
    [
      eventType,
      guestCount,
      servingStyle,
      activeSelectedCounters,
      activeSelectedDecor,
      activeSelectedInfraIds,
      selectedDishes.length,
      activeSelectedFoodMenu,
      specialistsFeeCost,
      staffRequired,
      dryIceBackup,
      cateringPricing,
    ]
  );

  // Real-time Team Availability & Auto-Pause Guard for Selected Date
  const dateAvailability = useMemo(
    () =>
      evaluateDateTeamAvailability(
        eventDate,
        cateringTeams,
        bulkInquiries,
        pricing.safeGuestCount
      ),
    [eventDate, cateringTeams, bulkInquiries, pricing.safeGuestCount]
  );

  const nextOpenDate = useMemo(
    () =>
      dateAvailability.isDateFull
        ? findNextAvailableCateringDate(eventDate, cateringTeams, bulkInquiries)
        : null,
    [dateAvailability.isDateFull, eventDate, cateringTeams, bulkInquiries]
  );

  useEffect(() => {
    if (
      preferredTeamId &&
      !dateAvailability.availableTeams.some((t) => t.id === preferredTeamId)
    ) {
      setPreferredTeamId('');
    }
  }, [preferredTeamId, dateAvailability.availableTeams]);

  const assignedTeamPreview = useMemo(
    () =>
      pickBestTeamForBooking(
        eventDate,
        pricing.safeGuestCount,
        cateringTeams,
        bulkInquiries,
        preferredTeamId || undefined
      ),
    [eventDate, pricing.safeGuestCount, cateringTeams, bulkInquiries, preferredTeamId]
  );

  const isAutoPausedByCapacity = Boolean(
    cateringPricing.autoPauseWhenTeamsFull && dateAvailability.isDateFull
  );
  const effectiveBookingBlocked = isServicePaused || isAutoPausedByCapacity;

  const whatsappDigits = (
    settings.theme.footerWhatsappNumber || STORE_LOCATION.phone
  ).replace(/[^\d]/g, '');
  const telHref = `tel:${STORE_LOCATION.phone.replace(/\s+/g, '')}`;

  const handleApplyReadyPackage = (pkg: BulkPackage) => {
    const preset = matchReadyPackagePreset(pkg, cateringPricing);
    setAppliedPackage(pkg);
    setEventType(preset.eventType);
    setGuestCount(preset.guestCount);
    setGuestInputText(String(preset.guestCount));
    setServingStyle(preset.servingStyle);
    if (preset.counters.length > 0) setSelectedCounters(preset.counters);
    if (preset.decor.length > 0) setSelectedDecor(preset.decor);
    setNotes(
      `Selected Curated Package: ${pkg.title} (Starting ₹${pkg.startingPrice.toLocaleString('en-IN')}) · ${pkg.includes.join(', ')}`
    );
    onNotify?.(`Applied ${pkg.title} — ${preset.guestCount} guests configured`);
    window.scrollTo({ top: 320, behavior: 'smooth' });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (isServicePaused) {
      const msg =
        servicePauseMessage ||
        'Catering desk bookings are temporarily paused by admin. Please check back soon.';
      setFormError(msg);
      onNotify?.(msg);
      return;
    }

    if (isAutoPausedByCapacity) {
      const msg = nextOpenDate
        ? `All catering teams are engaged on ${formatLuxuryEventDate(eventDate)}. Next open slot: ${formatLuxuryEventDate(nextOpenDate)}.`
        : cateringPricing.teamsFullPauseMessage;
      setFormError(msg);
      onNotify?.(msg);
      return;
    }

    if (!venue.trim()) {
      const msg = 'Please enter your Event Venue Name & Landmark in Step 01.';
      setFormError(msg);
      onNotify?.(msg);
      return;
    }

    const phoneDigits = contactPhone.replace(/[^\d]/g, '');
    if (!contactName.trim() || phoneDigits.length < 10) {
      const msg = 'Please enter your Host Name and a valid 10-digit Mobile / WhatsApp number.';
      setFormError(msg);
      onNotify?.(msg);
      return;
    }

    if (cateringPricing.requirePolicyAcceptance && !policyAccepted) {
      const msg =
        'Please review and accept the Package Lock, Equipment Care & Damage Liability Policy in Step 04 before locking your booking.';
      setFormError(msg);
      onNotify?.(msg);
      return;
    }

    const teamToAssign = assignedTeamPreview;
    const bookingPayload: Omit<BulkInquiry, 'id' | 'createdAt' | 'status'> = {
      contactName: contactName.trim(),
      contactPhone: contactPhone.trim(),
      customerEmail: customerEmail.trim() || undefined,
      eventType,
      religionTradition,
      customTraditionNote:
        religionTradition === 'Other Custom Tradition'
          ? customTraditionNote.trim() || undefined
          : undefined,
      guestTier: getGuestTierLabel(pricing.safeGuestCount, cateringPricing),
      guestCountNumber: pricing.safeGuestCount,
      eventDate,
      eventTime,
      venue: `${venue.trim() || 'Venue To Be Confirmed'}, ${cityArea}`,
      cityArea,
      venueType,
      servingStyle,
      menuMix:
        activeSelectedFoodMenu.length > 0
          ? activeSelectedFoodMenu
          : selectedDishes.length > 0
            ? selectedDishes
            : activeSelectedCounters.length > 0
              ? activeSelectedCounters
              : ['Artisanal Gelato Counter'],
      selectedFoodMenu: activeSelectedFoodMenu,
      foodMenuExtraCost: pricing.foodMenuExtraCost,
      selectedDishes,
      liveCounters: activeSelectedCounters,
      decorAddons: activeSelectedDecor,
      selectedInfraIds: activeSelectedInfraIds,
      selectedInfraItems: selectedInfraItems.map((item) => ({
        id: item.id,
        category: item.category,
        name: item.name,
        designStyle: item.designStyle,
        price: item.price,
      })),
      infraCost: pricing.infraCost,
      dietaryPrefs,
      staffRequired,
      dryIceBackup,
      selectedPartnerBrand: selectedPartnerBrand || undefined,
      partnerBrandFee: partnerBrandFee || undefined,
      selectedMasterChef: selectedMasterChef || undefined,
      masterChefFee: masterChefFee || undefined,
      selectedEventOrganiser: selectedEventOrganiser || undefined,
      eventOrganiserFee: eventOrganiserFee || undefined,
      specialistsFeeCost: specialistsFeeCost || undefined,
      assignedTeamId: teamToAssign?.id,
      assignedTeamName: teamToAssign?.name,
      assignedTeamStrength: teamToAssign?.strengthCount,
      appliedPackageId: appliedPackage?.id,
      appliedPackageTitle: appliedPackage?.title,
      perGuestBaseRate: pricing.effectiveMenuPerGuest,
      effectivePerGuest: pricing.effectivePerGuest,
      plateSubtotal: pricing.plateSubtotal,
      countersCost: pricing.countersCost,
      decorCost: pricing.decorCost,
      staffCost: pricing.staffCost,
      dryIceCost: pricing.dryIceCost,
      discountPct: pricing.discountPct,
      discountSavings: pricing.discountSavings,
      advancePercent: pricing.advancePercent,
      advanceAmount: pricing.advanceAmount,
      advancePaymentMode,
      policyAccepted,
      policyAcceptedAtIso: policyAccepted ? new Date().toISOString() : undefined,
      policyTitleSnapshot: cateringPricing.bookingPolicyTitle,
      estimatedQuote: pricing.estimatedQuote,
      notes: (() => {
        const hallNote = selectedPartnerHall
          ? `Partner Venue Selected: ${selectedPartnerHall.venueName}${
              selectedPartnerHall.hallName
                ? ` | Hall/Lawn: ${selectedPartnerHall.hallName}${
                    selectedPartnerHall.indoorOutdoor ? ` (${selectedPartnerHall.indoorOutdoor})` : ''
                  }${
                    selectedPartnerHall.seating
                      ? `, Seat ${selectedPartnerHall.seating} / Float ${selectedPartnerHall.floating ?? '-'}`
                      : ''
                  }${
                    selectedPartnerHall.areaSqFt
                      ? `, ${selectedPartnerHall.areaSqFt.toLocaleString('en-IN')} sq.ft`
                      : ''
                  }${
                    typeof selectedPartnerHall.rentalInr === 'number'
                      ? `, Base Rental ₹${selectedPartnerHall.rentalInr.toLocaleString('en-IN')} (separate from catering)`
                      : ''
                  }`
                : ''
            }`
          : '';
        const base =
          notes.trim() || `Point-to-point catering booking for ${eventType} (${religionTradition}).`;
        return hallNote ? `${hallNote}\n${base}` : base;
      })(),
    };

    const refId = onSubmitCateringBooking(bookingPayload);

    // Save ref locally so customer always sees their dispute-proof estimate in My Account
    try {
      const storageKey = 'oms_customer_catering_refs_v1';
      const raw = localStorage.getItem(storageKey);
      const parsed: string[] = raw ? JSON.parse(raw) : [];
      const nextRefs = [refId, ...parsed.filter((r) => r !== refId)].slice(0, 50);
      localStorage.setItem(storageKey, JSON.stringify(nextRefs));
    } catch {
      // Ignore storage quota issues safely
    }

    const fullSnapshot: BulkInquiry = {
      ...bookingPayload,
      id: refId,
      createdAt: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      status: 'New Inquiry',
    };
    setLastSubmittedInquiry(fullSnapshot);

    setSubmittedRef({
      id: refId,
      total: pricing.estimatedQuote,
      advance: pricing.advanceAmount,
      perGuest: pricing.effectivePerGuest,
      eventType,
      eventDate,
      guestCount: pricing.safeGuestCount,
      tradition: religionTradition,
      infraCount: selectedInfraItems.length,
      foodMenuCount: activeSelectedFoodMenu.length,
      advanceMode: advancePaymentMode,
      teamName: teamToAssign?.name,
      teamStrength: teamToAssign?.strengthCount,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDownloadLiveEstimatePdf = () => {
    const draftSnapshot: BulkInquiry = {
      id: 'EST-DRAFT',
      createdAt: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      status: 'New Inquiry',
      contactName: contactName.trim() || profile.name || 'Valued Guest',
      contactPhone: contactPhone.trim() || profile.phone || '-',
      customerEmail: customerEmail.trim() || profile.email || undefined,
      eventType,
      religionTradition,
      customTraditionNote:
        religionTradition === 'Other Custom Tradition'
          ? customTraditionNote.trim() || undefined
          : undefined,
      guestTier: getGuestTierLabel(pricing.safeGuestCount, cateringPricing),
      guestCountNumber: pricing.safeGuestCount,
      eventDate,
      eventTime,
      venue: `${venue.trim() || 'Venue To Be Confirmed'}, ${cityArea}`,
      cityArea,
      venueType,
      servingStyle,
      menuMix:
        activeSelectedFoodMenu.length > 0
          ? activeSelectedFoodMenu
          : activeSelectedCounters.length > 0
            ? activeSelectedCounters
            : ['Artisanal Gelato Counter'],
      selectedFoodMenu: activeSelectedFoodMenu,
      foodMenuExtraCost: pricing.foodMenuExtraCost,
      selectedDishes,
      liveCounters: activeSelectedCounters,
      decorAddons: activeSelectedDecor,
      selectedInfraIds: activeSelectedInfraIds,
      selectedInfraItems: selectedInfraItems.map((item) => ({
        id: item.id,
        category: item.category,
        name: item.name,
        designStyle: item.designStyle,
        price: item.price,
      })),
      infraCost: pricing.infraCost,
      dietaryPrefs,
      staffRequired,
      dryIceBackup,
      selectedPartnerBrand: selectedPartnerBrand || undefined,
      partnerBrandFee: partnerBrandFee || undefined,
      selectedMasterChef: selectedMasterChef || undefined,
      masterChefFee: masterChefFee || undefined,
      selectedEventOrganiser: selectedEventOrganiser || undefined,
      eventOrganiserFee: eventOrganiserFee || undefined,
      specialistsFeeCost: specialistsFeeCost || undefined,
      assignedTeamId: assignedTeamPreview?.id,
      assignedTeamName: assignedTeamPreview?.name,
      assignedTeamStrength: assignedTeamPreview?.strengthCount,
      appliedPackageId: appliedPackage?.id,
      appliedPackageTitle: appliedPackage?.title,
      perGuestBaseRate: pricing.effectiveMenuPerGuest,
      effectivePerGuest: pricing.effectivePerGuest,
      plateSubtotal: pricing.plateSubtotal,
      countersCost: pricing.countersCost,
      decorCost: pricing.decorCost,
      staffCost: pricing.staffCost,
      dryIceCost: pricing.dryIceCost,
      discountPct: pricing.discountPct,
      discountSavings: pricing.discountSavings,
      advancePercent: pricing.advancePercent,
      advanceAmount: pricing.advanceAmount,
      advancePaymentMode,
      policyAccepted,
      policyTitleSnapshot: cateringPricing.bookingPolicyTitle,
      estimatedQuote: pricing.estimatedQuote,
      notes: notes.trim() || `Pre-lock catering estimate for ${eventType} (${religionTradition}).`,
    };
    void downloadCateringEstimatePdf(draftSnapshot, settings, activeFoodMenu, {
      isDraftPreview: true,
      customCategories: cateringPricing.customFoodCategories,
    }).then((fileName) => {
      onNotify?.(`Estimate PDF downloaded: ${fileName}`);
    });
  };

  const availableMenuChoices = useMemo(
    () => menuItems.filter((m) => m.available).slice(0, 12),
    [menuItems]
  );

  return (
    <div className="flex flex-col bg-[#FFF8F0] text-[#1D1B17]">
      {/* HERO BANNER */}
      <section className="relative bg-[#1B130E] text-white overflow-hidden">
        <div className="absolute inset-0">
          <OptimizedImage
            src={config.cateringHeroImage}
            alt="One More Scoop Royal Event Catering"
            priority
            className="w-full h-full object-cover opacity-75"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#1A110C]/92 via-[#1A110C]/75 to-[#1A110C]/40"
          />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-2xl flex flex-col gap-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E6B980]">
              Point-to-Point Celebration Catering Studio
            </p>
            <h1
              className="font-display text-3xl sm:text-5xl font-bold leading-tight text-white"
              style={{ textWrap: 'balance' }}
            >
              Book Luxury Catering for Shaadi, Birthdays &amp; Grand Events
            </h1>
            <p className="text-sm sm:text-base text-white/85 leading-relaxed">
              Configure your occasion, live counters, menu selection, collaborating catering house,
              master chef supervision, and event organiser in one effortless flow with instant
              transparent pricing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenFoodExhibition}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#E6B980] text-[#1D140E] text-xs font-bold hover:bg-[#f0c996] hover:-translate-y-0.5 transition-all whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Visit Food Exhibition &amp; Partners</span>
            </button>
            {onOpenCakeStudio && (
              <button
                type="button"
                onClick={onOpenCakeStudio}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#1D140E]/60 hover:bg-white/15 text-white border border-white/35 backdrop-blur-sm transition-colors text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Cake className="w-4 h-4 text-[#FEB693] shrink-0" />
                <span>Design Custom Cake</span>
              </button>
            )}
            {onOpenDecorGifts && (
              <button
                type="button"
                onClick={() => onOpenDecorGifts('decor')}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#1D140E]/60 hover:bg-white/15 text-white border border-white/35 backdrop-blur-sm transition-colors text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Gift className="w-4 h-4 text-[#FEB693] shrink-0" />
                <span>Party Decor &amp; Gifts</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* CONFIRMED BOOKING BANNER */}
      {submittedRef && (
        <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-8">
          <div className="rounded-2xl bg-[#EEF8F2] border border-[#1E6B43]/35 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-[#1E6B43] text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="font-mono text-xs font-bold text-[#1E6B43]">
                  Booking Logged · Reference #{submittedRef.id}
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1D1B17] mt-0.5">
                  Your {submittedRef.eventType} Catering Plan Is Confirmed with Our Desk!
                </h2>
                <p className="text-sm text-[#52443D] mt-1">
                  Date: <strong className="font-mono">{formatLuxuryEventDate(submittedRef.eventDate)}</strong> ·{' '}
                  <strong className="font-mono">{submittedRef.guestCount} Guests</strong> ·{' '}
                  <strong className="font-mono">₹{submittedRef.perGuest}/guest</strong> · Est. Quote:{' '}
                  <strong className="font-mono">
                    ₹{submittedRef.total.toLocaleString('en-IN')}
                  </strong>{' '}
                  ({cateringPricing.advancePercent}% Token Advance: ₹{submittedRef.advance.toLocaleString('en-IN')} via {submittedRef.advanceMode || 'UPI'})
                  {submittedRef.tradition && (
                    <>
                      {' '}· Tradition: <strong>{submittedRef.tradition}</strong>
                    </>
                  )}
                  {submittedRef.infraCount ? (
                    <>
                      {' '}· Gate-to-Stage Setup: <strong>{submittedRef.infraCount} items</strong>
                    </>
                  ) : null}
                  {submittedRef.teamName && (
                    <>
                      {' '}· Assigned Team:{' '}
                      <strong>
                        {submittedRef.teamName}
                        {submittedRef.teamStrength ? ` (${submittedRef.teamStrength} Specialists)` : ''}
                      </strong>
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {lastSubmittedInquiry && (
                <button
                  type="button"
                  onClick={() => {
                    void downloadCateringEstimatePdf(
                      lastSubmittedInquiry,
                      settings,
                      activeFoodMenu,
                      {
                        isDraftPreview: false,
                        customCategories: cateringPricing.customFoodCategories,
                      }
                    ).then((file) => {
                      onNotify?.(`Official booking PDF saved: ${file}`);
                    });
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#411902] text-[#F5D8A8] text-xs font-bold hover:bg-[#5C2E14] transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Official Booking PDF</span>
                </button>
              )}
              {whatsappDigits && (
                <a
                  href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
                    `Hello One More Scoop Catering Desk! Booking Ref: ${submittedRef.id}\nOccasion: ${submittedRef.eventType}${submittedRef.tradition ? ` (${submittedRef.tradition})` : ''}\nDate: ${submittedRef.eventDate}\nGuests: ${submittedRef.guestCount}\nPer Guest Avg: ₹${submittedRef.perGuest}\nEstimated Total: ₹${submittedRef.total.toLocaleString('en-IN')}\nToken Advance (${cateringPricing.advancePercent}%): ₹${submittedRef.advance.toLocaleString('en-IN')} [${submittedRef.advanceMode || 'UPI'}]${submittedRef.foodMenuCount ? `\nBhojan Food Menu Items: ${submittedRef.foodMenuCount}` : ''}${submittedRef.infraCount ? `\nGate-to-Stage Infra Selected: ${submittedRef.infraCount} items` : ''}${submittedRef.teamName ? `\nAssigned Team: ${submittedRef.teamName} (${submittedRef.teamStrength ?? ''} Crew)` : ''}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1E6B43] text-white text-xs font-bold hover:opacity-95 transition-opacity"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Send Brief on WhatsApp</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setSubmittedRef(null)}
                className="px-4 py-2.5 rounded-full border border-[#1E6B43]/30 text-[#1E6B43] text-xs font-semibold hover:bg-white cursor-pointer"
              >
                Plan Another Event
              </button>
            </div>
          </div>
        </section>
      )}

      {/* MAIN POINT-TO-POINT CATERING WIZARD + STICKY QUOTE */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
        >
          {/* Left 8 Columns: Guided 4-Step Builder */}
          <div className="lg:col-span-8 flex flex-col gap-8">
            {/* STEP 1: OCCASION, DATE & GUEST SCALE */}
            <div className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-6 sm:p-8 flex flex-col gap-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                    Step 01 · Occasion &amp; Schedule
                  </p>
                  <h2 className="font-display text-2xl font-bold text-[#1D1B17] mt-1">
                    Select Your Event Type &amp; Guest Scale
                  </h2>
                </div>
                {appliedPackage && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FAF4EC] border border-[#A5374F]/35 text-xs font-semibold text-[#411902]">
                    <span>Package Ref: {appliedPackage.title}</span>
                    <button
                      type="button"
                      onClick={() => setAppliedPackage(null)}
                      className="text-[#A5374F] hover:underline font-bold cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              {/* Luxury Occasion Showcase Cards */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                  {activeOccasions.map((occ) => {
                    const active = eventType === occ.label;
                    const inclusionsCount = occ.inclusions?.length ?? 0;
                    return (
                      <article
                        key={occ.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setEventType(occ.label)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setEventType(occ.label);
                          }
                        }}
                        className={`group flex flex-col rounded-xl overflow-hidden text-left transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#411902] ${
                          active
                            ? 'bg-[#2C1407] text-white border border-[#411902] shadow-lg ring-1 ring-[#D4A373]/70'
                            : 'bg-[#FFFDF9] text-[#1D1B17] border border-[#E3D4C8] hover:border-[#8B4513]/60 hover:-translate-y-0.5 hover:shadow-md'
                        }`}
                      >
                        {/* Card Photography */}
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#311A0E]">
                          {occ.imageUrl ? (
                            <OptimizedImage
                              src={occ.imageUrl}
                              alt={occ.label}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-[#411902] via-[#6B3312] to-[#231005]" />
                          )}
                          <div
                            className={`absolute inset-0 bg-gradient-to-t ${
                              active
                                ? 'from-[#2C1407]/80 via-[#2C1407]/20 to-transparent'
                                : 'from-black/45 via-transparent to-transparent'
                            }`}
                          />
                          {active && (
                            <div className="absolute top-2.5 right-2.5 h-6 w-6 rounded-full bg-[#F1CBA0] text-[#2C1407] flex items-center justify-center shadow-sm">
                              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            </div>
                          )}
                          <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2">
                            <p className="font-mono text-[10px] tracking-[0.12em] uppercase text-[#FCE7CE] truncate">
                              {occ.badge || 'Curated Tier'}
                            </p>
                          </div>
                        </div>

                        {/* Card Copy */}
                        <div className="p-3.5 flex flex-col flex-1 gap-2">
                          <div className="space-y-1 flex-1">
                            <h3
                              className={`font-display text-[15px] font-bold leading-snug ${
                                active ? 'text-white' : 'text-[#1D1B17]'
                              }`}
                            >
                              {occ.label}
                            </h3>
                            <p
                              className={`text-[11px] leading-snug line-clamp-2 ${
                                active ? 'text-white/75' : 'text-[#6E5D55]'
                              }`}
                            >
                              {occ.desc}
                            </p>
                            {(occ.idealGuests || occ.serviceDuration) && (
                              <p
                                className={`text-[10px] pt-0.5 truncate ${
                                  active ? 'text-[#E6B980]/90' : 'text-[#85746C]'
                                }`}
                              >
                                {occ.idealGuests || `Min ${occ.minGuests || 25} guests`}
                                {occ.serviceDuration ? ` · ${occ.serviceDuration}` : ''}
                              </p>
                            )}
                          </div>

                          {/* Rate + Inspect Details Footer */}
                          <div
                            className={`pt-2.5 border-t flex items-center justify-between gap-2 ${
                              active ? 'border-white/15' : 'border-[#EDE2D8]'
                            }`}
                          >
                            <p className="tabular-nums leading-none">
                              <span
                                className={`font-display text-lg font-bold ${
                                  active ? 'text-[#F5D0A1]' : 'text-[#411902]'
                                }`}
                              >
                                ₹{occ.basePerPlate}
                              </span>
                              <span
                                className={`text-[10px] ml-0.5 ${
                                  active ? 'text-white/70' : 'text-[#85746C]'
                                }`}
                              >
                                /guest
                              </span>
                            </p>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectedOccasion(occ);
                              }}
                              className={`text-[11px] font-semibold inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 hover:underline cursor-pointer ${
                                active ? 'text-[#FCE7CE]' : 'text-[#8B4513]'
                              }`}
                              aria-label={`View what is included in ${occ.label}`}
                            >
                              <span>{inclusionsCount > 0 ? 'Included' : 'Details'}</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Selected Package Quick Transparency Bar */}
                {(() => {
                  const selectedOcc =
                    activeOccasions.find((o) => o.label === eventType) || activeOccasions[0];
                  if (!selectedOcc) return null;
                  return (
                    <div className="rounded-xl bg-[#FAF4EC] border border-[#E3D4C8] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#411902] leading-snug">
                          Selected: <span className="font-display text-sm">{selectedOcc.label}</span>
                          <span className="mx-1.5 text-[#C5B0A2]">·</span>
                          <span className="font-mono tabular-nums text-[#8B4513]">
                            ₹{selectedOcc.basePerPlate}/guest
                          </span>
                          {selectedOcc.inclusions && selectedOcc.inclusions.length > 0 && (
                            <>
                              <span className="mx-1.5 text-[#C5B0A2]">·</span>
                              <span className="text-[#1E6B43]">
                                {selectedOcc.inclusions.length} core inclusions
                              </span>
                            </>
                          )}
                        </p>
                        <p className="text-[11px] text-[#6E5D55] mt-0.5 line-clamp-1">
                          {selectedOcc.dietaryNote || selectedOcc.desc}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInspectedOccasion(selectedOcc)}
                        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#411902]/25 text-[#411902] text-xs font-semibold hover:bg-[#411902] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Inspect ₹{selectedOcc.basePerPlate}/guest Breakdown</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })()}
              </div>

              {/* Cultural & Religious Ceremony Style */}
              <div className="flex flex-col gap-3 pt-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-sm font-display font-bold text-[#1D1B17]">
                      Ceremony Tradition &amp; Gate-to-Stage Theme Alignment
                    </p>
                    <p className="text-xs text-[#6E5D55] mt-0.5">
                      Tailors mandap, gate blooms, seating flow, colour story &amp; dietary protocol
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 items-stretch">
                  {activeTraditions.map((trad) => {
                    const active = religionTradition === trad.id;
                    const palette =
                      trad.colorPalette && trad.colorPalette.length > 0
                        ? trad.colorPalette
                        : ['#411902', '#B45309', '#FAF4EC', '#1D1B17'];
                    return (
                      <article
                        key={trad.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setReligionTradition(trad.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setReligionTradition(trad.id);
                          }
                        }}
                        className={`group flex flex-col rounded-xl overflow-hidden text-left transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#411902] ${
                          active
                            ? 'bg-[#FAF4EC] border border-[#411902] shadow-sm ring-1 ring-[#411902]/40'
                            : 'bg-[#FFFDF9] border border-[#E3D4C8] hover:border-[#8B4513]/60 hover:-translate-y-0.5 hover:shadow-xs'
                        }`}
                      >
                        {/* Slim Heritage Palette Band */}
                        <div className="h-1.5 w-full flex shrink-0">
                          {palette.map((hex, i) => (
                            <div
                              key={`${hex}-${i}`}
                              className="flex-1 h-full"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>

                        <div className="p-3.5 flex flex-col flex-1 gap-2">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-display text-sm font-bold text-[#1D1B17] leading-snug">
                              {trad.label}
                            </h3>
                            {active && (
                              <span className="h-5 w-5 rounded-full bg-[#411902] text-white flex items-center justify-center shrink-0">
                                <Check className="w-3 h-3 stroke-[2.5]" />
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#5A4B43] leading-relaxed flex-1">
                            {trad.setupNote}
                          </p>
                          <div className="pt-2 border-t border-[#EAE0D7] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1" aria-label="Theme colour palette">
                              {palette.slice(0, 4).map((hex, i) => (
                                <span
                                  key={`${hex}-dot-${i}`}
                                  className="w-3 h-3 rounded-full border border-black/15"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectedTradition(trad);
                              }}
                              className="text-[11px] font-semibold text-[#8B4513] hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                              aria-label={`View styling guide for ${trad.label}`}
                            >
                              <span>Styling Guide</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
                {religionTradition === 'Other Custom Tradition' && (
                  <input
                    type="text"
                    value={customTraditionNote}
                    onChange={(e) => setCustomTraditionNote(e.target.value)}
                    placeholder="Specify ceremony rituals, colour palette, or regional gate/stage customs..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-xs focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                  />
                )}
              </div>

              {/* Guest Count Slider + Exact Numeric Input + Quick Presets */}
              <div className="p-4 sm:p-5 rounded-xl bg-[#FAF4EC] border border-[#D7C2B9]/60 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label
                    htmlFor="catering-guest-range"
                    className="text-sm font-bold text-[#411902] flex items-center gap-2"
                  >
                    <Users className="w-4 h-4 text-[#A5374F]" />
                    <span>Expected Guest Count</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#D7C2B9] px-2.5 py-1">
                      <input
                        type="number"
                        aria-label="Exact expected guest count"
                        min={10}
                        max={10000}
                        step={1}
                        value={guestInputText}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setGuestInputText(raw);
                          const parsed = Math.round(Number(raw));
                          if (raw.trim() !== '' && Number.isFinite(parsed) && parsed >= 10) {
                            setGuestCount(Math.min(10000, parsed));
                          }
                        }}
                        onBlur={() => {
                          const parsed = Math.round(Number(guestInputText));
                          const clamped = Number.isFinite(parsed)
                            ? Math.max(10, Math.min(10000, parsed))
                            : 50;
                          setGuestCount(clamped);
                          setGuestInputText(String(clamped));
                        }}
                        className="w-16 font-mono text-base font-bold text-[#411902] tabular-nums bg-transparent focus:outline-none text-right"
                      />
                      <span className="text-xs font-semibold text-[#52443D]">Guests</span>
                    </div>
                    {pricing.discountPct > 0 && (
                      <span className="text-xs font-semibold text-[#1E6B43]">
                        · {pricing.discountPct}% Bulk Tier Off
                      </span>
                    )}
                  </div>
                </div>

                <input
                  id="catering-guest-range"
                  type="range"
                  min={10}
                  max={1500}
                  step={5}
                  value={Math.min(1500, Math.max(10, guestCount))}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    setGuestCount(nextVal);
                    setGuestInputText(String(nextVal));
                  }}
                  className="w-full accent-[#411902] cursor-pointer"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {guestPresetOptions.map((preset) => {
                      const active =
                        preset === 1000 ? guestCount >= 1000 : guestCount === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setGuestCount(preset);
                            setGuestInputText(String(preset));
                          }}
                          className={`px-3 py-1 rounded-full font-mono text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#411902] text-white'
                              : 'bg-white border border-[#D7C2B9] text-[#52443D] hover:border-[#411902]'
                          }`}
                        >
                          {preset === 1000 ? '1000+' : preset}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[11px] font-mono text-[#52443D] tabular-nums">
                    Menu Base: ₹{pricing.effectiveMenuPerGuest}/guest · All-in: ₹
                    {pricing.effectivePerGuest}/guest
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#411902] mb-1">
                    Event Date *
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#85746C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      required
                      min={todayIso}
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#411902] mb-1">
                    Start Time
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-[#85746C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="time"
                      value={eventTime}
                      onChange={(e) => setEventTime(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#411902] mb-1">
                    Locality / City
                  </label>
                  <select
                    value={cityArea}
                    onChange={(e) => setCityArea(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                  >
                    {serviceAreaOptions.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                    {!serviceAreaOptions.includes(cityArea) && cityArea && (
                      <option value={cityArea}>{cityArea}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#411902] mb-1">
                    Venue Setting
                  </label>
                  <select
                    value={venueType}
                    onChange={(e) =>
                      setVenueType(e.target.value as NonNullable<BulkInquiry['venueType']>)
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                  >
                    {venueTypeOptions.map((vt) => (
                      <option key={vt} value={vt}>
                        {vt}
                      </option>
                    ))}
                    {!venueTypeOptions.includes(venueType) && venueType && (
                      <option value={venueType}>{venueType}</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#411902]">
                    Venue Name &amp; Landmark *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      document
                        .getElementById('catering-partner-venues')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#A5374F] hover:underline cursor-pointer"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>
                      {selectedPartnerHall ? 'Change Partner Hall' : 'Browse Partner Venues & Halls'}
                    </span>
                  </button>
                </div>

                {selectedPartnerHall && (
                  <div className="rounded-xl bg-[#FFF8EE] border border-[#C99B63] px-4 py-3 flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E6B43] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Selected Partner Hall / Venue</span>
                      </p>
                      <p className="text-sm font-bold text-[#411902] mt-0.5">
                        {selectedPartnerHall.hallName
                          ? `${selectedPartnerHall.hallName} · ${selectedPartnerHall.venueName}`
                          : selectedPartnerHall.venueName}
                      </p>
                      <p className="text-[11px] text-[#6B574C] mt-0.5 tabular-nums">
                        {selectedPartnerHall.indoorOutdoor && (
                          <span>{selectedPartnerHall.indoorOutdoor} · </span>
                        )}
                        {selectedPartnerHall.seating && (
                          <span>
                            Seat {selectedPartnerHall.seating} / Float{' '}
                            {selectedPartnerHall.floating ?? '-'} ·{' '}
                          </span>
                        )}
                        {selectedPartnerHall.areaSqFt && (
                          <span>
                            {selectedPartnerHall.areaSqFt.toLocaleString('en-IN')} sq.ft
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {typeof selectedPartnerHall.rentalInr === 'number' && (
                        <div className="text-right">
                          <span className="block text-[9.5px] uppercase tracking-wider text-[#85746C] font-bold">
                            Hall Base Slot
                          </span>
                          <span className="font-mono text-sm font-bold text-[#A5374F] tabular-nums">
                            ₹{selectedPartnerHall.rentalInr.toLocaleString('en-IN')}
                          </span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPartnerHall(null);
                          setVenue('');
                        }}
                        className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="e.g., Hindalco Club Lawn / Hotel Ashoka Banquet Hall, Renukoot"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-sm focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                />
              </div>

              {/* TEAM STRENGTH & SAME-DATE AVAILABILITY SHOWCASE */}
              <div className="pt-4 border-t border-[#D7C2B9]/55 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#FAF4EC] border border-[#D7C2B9]/70 text-[#411902] flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4 text-[#A5374F]" />
                    </div>
                    <div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-[#1D1B17]">
                        One More Scoop Handling Teams &amp; Live Strength
                      </h3>
                      <p className="text-xs text-[#52443D] tabular-nums">
                        {dateAvailability.isDateFull
                          ? `0 of ${dateAvailability.activeTeamsCount} Handling Teams Vacant on ${formatLuxuryEventDate(eventDate)}`
                          : `${dateAvailability.availableTeams.length} of ${dateAvailability.activeTeamsCount} Teams Available · ${dateAvailability.freeCrewStrength} Crew Specialists Ready for ${formatLuxuryEventDate(eventDate)}`}
                      </p>
                    </div>
                  </div>

                  {!dateAvailability.isDateFull && preferredTeamId && (
                    <button
                      type="button"
                      onClick={() => setPreferredTeamId('')}
                      className="text-xs font-semibold text-[#A5374F] hover:underline cursor-pointer"
                    >
                      Auto-Assign Best Fit
                    </button>
                  )}
                </div>

                {/* Auto-Circulated Pause Notice when All Teams Are Engaged on Selected Date */}
                {isAutoPausedByCapacity && !isServicePaused && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="rounded-xl border border-[#E5B8C0] bg-gradient-to-br from-[#FFF9F6] via-[#FFFFFF] to-[#FFF2F4] p-5 flex flex-col gap-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#9F1239]/10 text-[#9F1239] flex items-center justify-center shrink-0">
                          <PauseCircle className="w-5 h-5" />
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold uppercase tracking-[0.14em] text-[#9F1239]">
                              Auto-Paused · All Teams Engaged
                            </span>
                            <span className="text-[#D7C2B9]" aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-[#411902] tabular-nums">
                              {formatLuxuryEventDate(eventDate)}
                            </span>
                          </div>
                          <p className="font-display text-base font-bold text-[#1D1B17]">
                            {cateringPricing.teamsFullPauseMessage}
                          </p>
                          <p className="text-xs text-[#52443D] flex flex-wrap items-center gap-1.5">
                            <CalendarClock className="w-3.5 h-3.5 text-[#A5374F]" />
                            <span>
                              {nextOpenDate
                                ? `Next Available Catering Slot: ${formatLuxuryEventDate(nextOpenDate)}`
                                : cateringPricing.teamsFullResumeHint ||
                                  activeServiceControl?.resumeLabel ||
                                  'Pick another event date or call our store desk.'}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {nextOpenDate && (
                          <button
                            type="button"
                            onClick={() => {
                              setEventDate(nextOpenDate);
                              setFormError(null);
                              onNotify?.(
                                `Switched to next open date: ${formatLuxuryEventDate(nextOpenDate)}`
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#411902] text-[#FCE6B8] text-xs font-semibold hover:bg-[#5C2E14] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <span>Switch to {formatLuxuryEventDate(nextOpenDate)}</span>
                          </button>
                        )}
                        <a
                          href={telHref}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#FAF2E6] text-xs font-semibold text-[#411902] whitespace-nowrap"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#A5374F]" />
                          <span>Call Desk</span>
                        </a>
                        {whatsappDigits && (
                          <a
                            href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
                              `Hello One More Scoop! I checked catering availability for ${eventDate} and saw all teams are engaged. Could you check if an extra team slot is possible?`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#1E6B43] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Team Roster Cards with Name, Crew Strength, Capacity & Date Availability */}
                {dateAvailability.activeTeamsCount > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {cateringTeams
                      .filter((t) => t.active)
                      .map((team) => {
                        const isEngaged = dateAvailability.engagedTeams.some(
                          (slot) => slot.team.id === team.id
                        );
                        const isChosen =
                          !isEngaged && assignedTeamPreview?.id === team.id;
                        const exceedsGuestCap = pricing.safeGuestCount > team.maxGuestCapacity;

                        return (
                          <button
                            key={team.id}
                            type="button"
                            disabled={isEngaged}
                            onClick={() => {
                              if (!isEngaged) setPreferredTeamId(team.id);
                            }}
                            className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-2.5 ${
                              isEngaged
                                ? 'bg-[#FAF5F4] border-[#E5C9C9] opacity-75 cursor-not-allowed'
                                : isChosen
                                  ? 'bg-[#FAF4EC] border-[#411902] ring-1 ring-[#411902] cursor-pointer'
                                  : 'bg-[#FFFDF9] border-[#D7C2B9]/80 hover:border-[#411902]/70 cursor-pointer'
                            }`}
                          >
                            <div className="flex flex-col gap-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <div
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                    isEngaged
                                      ? 'bg-[#9F1239]/10 text-[#9F1239]'
                                      : isChosen
                                        ? 'bg-[#411902] text-[#E6B980]'
                                        : 'bg-[#F4ECE1] text-[#411902]'
                                  }`}
                                >
                                  {renderTeamIcon(team.icon, 'w-4 h-4')}
                                </div>
                                <span
                                  className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                                    isEngaged
                                      ? 'text-[#9F1239]'
                                      : isChosen
                                        ? 'text-[#1E6B43]'
                                        : 'text-[#52443D]'
                                  }`}
                                >
                                  {isEngaged ? (
                                    <>
                                      <CalendarClock className="w-3.5 h-3.5" />
                                      <span>Engaged</span>
                                    </>
                                  ) : isChosen ? (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Assigned</span>
                                    </>
                                  ) : (
                                    <span>Ready</span>
                                  )}
                                </span>
                              </div>

                              <h4 className="text-sm font-bold text-[#1D1B17] leading-snug">
                                {team.name}
                              </h4>
                              <p className="text-[11px] font-mono font-semibold text-[#411902] tabular-nums">
                                {team.strengthCount} Specialists · Up to {team.maxGuestCapacity} Guests
                              </p>
                              <p className="text-[11px] text-[#52443D] leading-snug">
                                {team.specialty}
                              </p>
                            </div>

                            <div className="pt-2 border-t border-[#D7C2B9]/40 flex items-center justify-between gap-2 text-[11px] text-[#85746C]">
                              <span className="truncate">Lead: {team.captainName}</span>
                              {!isEngaged && exceedsGuestCap && (
                                <span className="text-[#B45309] font-semibold shrink-0">
                                  +Support Crew
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>

            {/* STEP 2: LIVE COUNTERS, MENU & DIETARY */}
            <div className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-6 sm:p-8 flex flex-col gap-6 shadow-xs">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                  Step 02 · Live Counters &amp; Menu
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1D1B17] mt-1">
                  Build Your Live Stations &amp; Signature Menu
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeCounters.map((station) => {
                  const checked = activeSelectedCounters.includes(station.name);
                  return (
                    <button
                      key={station.id}
                      type="button"
                      onClick={() => toggleInList(station.name, setSelectedCounters)}
                      className={`p-4 rounded-xl border text-left flex items-start justify-between gap-3 transition-all cursor-pointer ${
                        checked
                          ? 'bg-[#FAF4EC] border-[#411902] ring-1 ring-[#411902]'
                          : 'bg-[#FFFDF9] border-[#D7C2B9]/75 hover:border-[#411902]/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#1D1B17]">{station.name}</p>
                        <p className="text-xs text-[#52443D] mt-0.5">{station.note}</p>
                        <p className="font-mono text-xs font-semibold text-[#A5374F] mt-1.5 tabular-nums">
                          +₹{station.price.toLocaleString('en-IN')} setup
                        </p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                          checked
                            ? 'bg-[#411902] text-white'
                            : 'border border-[#D7C2B9] bg-white'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* BHOJAN / FULL INDIAN BANQUET FOOD MENU SELECTOR */}
              <div className="pt-4 border-t border-[#D7C2B9]/60 flex flex-col gap-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#A5374F]">
                      Complete Bhojan &amp; Banquet Food Menu
                    </p>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-[#1D1B17] mt-0.5">
                      Select Welcome Drinks, Starters, Main Course, Breads, Rice &amp; Mithai
                    </h3>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#411902] tabular-nums bg-[#FAF4EC] border border-[#D7C2B9] px-3 py-1 rounded-lg">
                    {activeSelectedFoodMenu.length} Selected
                    {pricing.foodMenuExtraCost > 0
                      ? ` · +₹${pricing.foodMenuExtraCost.toLocaleString('en-IN')}`
                      : ' · Included'}
                  </span>
                </div>

                {/* Search + Dietary & 22-Category Filter Strip */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-3.5 h-3.5 text-[#85746C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={foodMenuSearch}
                        onChange={(e) => {
                          setFoodMenuSearch(e.target.value);
                          setFoodVisibleLimit(40);
                        }}
                        placeholder={`Search ${activeFoodMenu.length} dishes (paneer, biryani, chaat, dosa, tikka, sweets...)`}
                        className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-xs text-[#1D1B17] placeholder:text-[#9E8D84] focus:outline-none focus:ring-2 focus:ring-[#411902]/30"
                      />
                    </div>
                    <div className="flex items-center gap-1 p-1 bg-[#F2E9DF] rounded-xl shrink-0 overflow-x-auto">
                      {(
                        [
                          ['all', 'All'],
                          ['veg', 'Pure Veg'],
                          ['non-veg', 'Non-Veg'],
                          ['jain', 'Jain'],
                        ] as const
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => {
                            setFoodDietFilter(val);
                            setFoodVisibleLimit(40);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            foodDietFilter === val
                              ? 'bg-[#411902] text-white'
                              : 'text-[#52443D] hover:text-[#1D1B17]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => {
                        setFoodMenuCat('all');
                        setFoodVisibleLimit(40);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        foodMenuCat === 'all'
                          ? 'bg-[#411902] text-white border-[#411902]'
                          : 'bg-[#FFFDF9] border-[#D7C2B9] text-[#52443D] hover:border-[#411902]'
                      }`}
                    >
                      All ({activeFoodMenu.length})
                    </button>
                    {allFoodCategories.map((cat) => {
                      const totalInCat = activeFoodMenu.filter((f) => f.category === cat.id).length;
                      if (totalInCat === 0) return null;
                      const pickedInCat = activeFoodMenu.filter(
                        (f) => f.category === cat.id && activeSelectedFoodMenu.includes(f.name)
                      ).length;
                      const active = foodMenuCat === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setFoodMenuCat(cat.id);
                            setFoodVisibleLimit(60);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                            active
                              ? 'bg-[#411902] text-white border-[#411902]'
                              : 'bg-[#FFFDF9] border-[#D7C2B9] text-[#52443D] hover:border-[#411902]'
                          }`}
                        >
                          <span className="font-mono text-[10px] opacity-70">
                            {String(cat.order).padStart(2, '0')}
                          </span>
                          <span>{cat.shortLabel}</span>
                          {pickedInCat > 0 && (
                            <span
                              className={`font-mono text-[10px] font-bold tabular-nums ${
                                active ? 'text-[#F5D8A8]' : 'text-[#A5374F]'
                              }`}
                            >
                              ({pickedInCat})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dish Selection Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {visibleFoodMenuItems.slice(0, foodVisibleLimit).map((dish) => {
                    const checked = activeSelectedFoodMenu.includes(dish.name);
                    const isVegDish = dish.isVeg !== false;
                    return (
                      <button
                        key={dish.id}
                        type="button"
                        onClick={() => toggleInList(dish.name, setSelectedFoodMenu)}
                        className={`p-3 rounded-xl border text-left flex items-start justify-between gap-2.5 transition-all cursor-pointer ${
                          checked
                            ? 'bg-[#FAF4EC] border-[#411902] ring-1 ring-[#411902]'
                            : 'bg-[#FFFDF9] border-[#D7C2B9]/75 hover:border-[#411902]/70'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start gap-2">
                            <span
                              title={isVegDish ? 'Pure Veg' : 'Non-Veg'}
                              className={`mt-1 w-3.5 h-3.5 shrink-0 inline-flex items-center justify-center rounded-[2px] border bg-white ${
                                isVegDish ? 'border-[#1E6B43]' : 'border-[#8E2424]'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isVegDish ? 'bg-[#1E6B43]' : 'bg-[#8E2424]'
                                }`}
                              />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs sm:text-[13px] font-bold text-[#1D1B17] leading-snug">
                                {dish.name}
                              </p>
                              {dish.desc && (
                                <p className="text-[11px] text-[#52443D] mt-0.5 leading-snug line-clamp-2">
                                  {dish.desc}
                                </p>
                              )}
                              <p className="text-[11px] mt-1 flex flex-wrap items-center gap-x-2">
                                <span
                                  className={`font-mono font-semibold tabular-nums ${
                                    dish.extraPerGuest > 0 ? 'text-[#A5374F]' : 'text-[#1E6B43]'
                                  }`}
                                >
                                  {dish.extraPerGuest > 0
                                    ? `+₹${dish.extraPerGuest}/guest`
                                    : 'Included'}
                                </span>
                                {isVegDish && dish.isJainFriendly && (
                                  <span className="text-[10px] font-medium text-[#1E6B43]">
                                    · Jain Opt
                                  </span>
                                )}
                                {!isVegDish && (
                                  <span className="text-[10px] font-medium text-[#8E2424]">
                                    · Non-Veg
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                            checked
                              ? 'bg-[#411902] text-white'
                              : 'border border-[#D7C2B9] bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                  {visibleFoodMenuItems.length === 0 && (
                    <p className="col-span-full text-xs text-[#85746C] py-6 text-center">
                      No dishes matched your search or filter. Try another keyword or switch category.
                    </p>
                  )}
                </div>

                {visibleFoodMenuItems.length > foodVisibleLimit && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setFoodVisibleLimit((n) => n + 48)}
                      className="px-4 py-2 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-xs font-bold text-[#411902] hover:border-[#411902] transition-colors cursor-pointer"
                    >
                      Show More Dishes ({visibleFoodMenuItems.length - foodVisibleLimit} remaining)
                    </button>
                  </div>
                )}
              </div>

              {/* Pick Specific Signature Dessert / Parlour Dishes */}
              <div className="pt-4 border-t border-[#D7C2B9]/50 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#411902] flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-[#A5374F]" />
                    <span>Add Gelato &amp; Parlour Specials from Our Kitchen (Optional)</span>
                  </p>
                  <span className="text-[11px] font-medium text-[#85746C]">
                    {cateringPricing.extraDishPerGuestFee > 0
                      ? `First ${cateringPricing.includedDishesCount} included · +₹${cateringPricing.extraDishPerGuestFee}/guest per extra`
                      : 'Included in your base ₹/guest rate'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {availableMenuChoices.map((dish) => {
                    const active = selectedDishes.includes(dish.name);
                    return (
                      <button
                        key={dish.id}
                        type="button"
                        onClick={() => toggleInList(dish.name, setSelectedDishes)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#411902] text-white border-[#411902]'
                            : 'bg-[#FFFDF9] border-[#D7C2B9] text-[#52443D] hover:border-[#411902] hover:text-[#1D1B17]'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {dish.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dietary Preferences */}
              <div className="flex flex-col gap-2">
                <p className="text-xs font-bold text-[#411902]">Dietary &amp; Kitchen Compliance</p>
                <div className="flex flex-wrap gap-2">
                  {dietaryOptionList.map((opt) => {
                    const active = dietaryPrefs.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleInList(opt, setDietaryPrefs)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1E6B43] text-white border-[#1E6B43]'
                            : 'bg-white border-[#D7C2B9] text-[#52443D] hover:border-[#1E6B43]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* STEP 3: PARTNER BRAND, MASTER CHEF, EVENT ORGANISER & STYLING */}
            <div className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-6 sm:p-8 flex flex-col gap-6 shadow-xs">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                  Step 03 · Specialists &amp; Hospitality Styling
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1D1B17] mt-1">
                  Assign Partner House, Master Chef &amp; Event Organiser
                </h2>
              </div>

              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-[#52443D]">
                    Select a specialist to view their full profile, awards, and whether coordination is complimentary or carries a separate fee.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenFoodExhibition}
                    className="text-xs font-semibold text-[#A5374F] hover:text-[#411902] transition-colors cursor-pointer"
                  >
                    Explore All Partners, Chefs &amp; Organisers →
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
                  {/* Partner Catering House */}
                  <div className="flex flex-col gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-[#411902]">
                      <Building2 className="w-3.5 h-3.5 text-[#A5374F]" />
                      <span>Collaborating Catering Partner</span>
                    </label>
                    <select
                      value={selectedPartnerBrand}
                      onChange={(e) => setSelectedPartnerBrand(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                    >
                      <option value="">One More Scoop Direct Team (Included)</option>
                      {activePartners.map((b) => {
                        const fee = Math.max(0, Math.round(b.bookingFee || 0));
                        return (
                          <option key={b.id} value={b.brandName}>
                            {b.brandName} ({fee > 0 ? `+₹${fee.toLocaleString('en-IN')}` : 'Included'})
                          </option>
                        );
                      })}
                    </select>
                    {selectedPartnerObj ? (
                      <div className="rounded-xl border border-[#D7C2B9]/85 bg-[#FAF4EC] p-3 flex flex-col gap-2 flex-1">
                        <div className="flex items-start gap-2.5">
                          <div className="w-9 h-9 rounded-lg bg-[#411902] text-[#E6B980] overflow-hidden flex items-center justify-center shrink-0 text-xs font-bold">
                            {selectedPartnerObj.logoUrl ? (
                              <OptimizedImage
                                src={selectedPartnerObj.logoUrl}
                                alt={selectedPartnerObj.brandName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              selectedPartnerObj.brandName.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#1D1B17] truncate">
                              {selectedPartnerObj.brandName}
                            </p>
                            <p className="text-[11px] text-[#52443D] line-clamp-1">
                              {selectedPartnerObj.partnershipTier} · {selectedPartnerObj.city}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#D7C2B9]/55 text-[11px]">
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              partnerBrandFee > 0 ? 'text-[#A5374F]' : 'text-[#1E6B43]'
                            }`}
                          >
                            {partnerBrandFee > 0
                              ? `+₹${partnerBrandFee.toLocaleString('en-IN')} Fee`
                              : 'Complimentary · ₹0'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setInspectedSpecialist({
                                kind: 'partner',
                                data: selectedPartnerObj,
                              })
                            }
                            className="inline-flex items-center gap-1 font-semibold text-[#411902] hover:text-[#A5374F] cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View Profile →</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#1E6B43] font-medium px-1">
                        Complimentary · Handled directly by One More Scoop team (₹0 extra).
                      </p>
                    )}
                  </div>

                  {/* Master Chef */}
                  <div className="flex flex-col gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-[#411902]">
                      <ChefHat className="w-3.5 h-3.5 text-[#A5374F]" />
                      <span>Preferred Master Chef</span>
                    </label>
                    <select
                      value={selectedMasterChef}
                      onChange={(e) => setSelectedMasterChef(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                    >
                      <option value="">Any Available Executive Chef (Included)</option>
                      {activeChefs.map((c) => {
                        const fee = Math.max(0, Math.round(c.bookingFee || 0));
                        return (
                          <option key={c.id} value={c.name}>
                            {c.name} — {c.experienceYears} yrs ({fee > 0 ? `+₹${fee.toLocaleString('en-IN')}` : 'Included'})
                          </option>
                        );
                      })}
                    </select>
                    {selectedChefObj ? (
                      <div className="rounded-xl border border-[#D7C2B9]/85 bg-[#FAF4EC] p-3 flex flex-col gap-2 flex-1">
                        <div className="flex items-start gap-2.5">
                          <div className="w-9 h-9 rounded-lg bg-[#411902] text-[#E6B980] overflow-hidden flex items-center justify-center shrink-0 text-xs font-bold">
                            {selectedChefObj.photoUrl ? (
                              <OptimizedImage
                                src={selectedChefObj.photoUrl}
                                alt={selectedChefObj.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              selectedChefObj.name.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#1D1B17] truncate">
                              {selectedChefObj.name}
                            </p>
                            <p className="text-[11px] text-[#52443D] line-clamp-1">
                              {selectedChefObj.experienceYears} yrs · {selectedChefObj.specialty}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#D7C2B9]/55 text-[11px]">
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              masterChefFee > 0 ? 'text-[#A5374F]' : 'text-[#1E6B43]'
                            }`}
                          >
                            {masterChefFee > 0
                              ? `+₹${masterChefFee.toLocaleString('en-IN')} Fee`
                              : 'Complimentary · ₹0'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setInspectedSpecialist({
                                kind: 'chef',
                                data: selectedChefObj,
                              })
                            }
                            className="inline-flex items-center gap-1 font-semibold text-[#411902] hover:text-[#A5374F] cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View Profile →</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#1E6B43] font-medium px-1">
                        Complimentary · Senior executive chef supervision included (₹0 extra).
                      </p>
                    )}
                  </div>

                  {/* Event Organiser */}
                  <div className="flex flex-col gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-[#411902]">
                      <Sparkles className="w-3.5 h-3.5 text-[#A5374F]" />
                      <span>Event Organiser / Handler</span>
                    </label>
                    <select
                      value={selectedEventOrganiser}
                      onChange={(e) => setSelectedEventOrganiser(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                    >
                      <option value="">Auto-Assign Best Handler (Included)</option>
                      {activeOrganisers.map((o) => {
                        const fee = Math.max(0, Math.round(o.bookingFee || 0));
                        return (
                          <option key={o.id} value={o.name}>
                            {o.name} ({o.eventsManaged}+ events · {fee > 0 ? `+₹${fee.toLocaleString('en-IN')}` : 'Included'})
                          </option>
                        );
                      })}
                    </select>
                    {selectedOrganiserObj ? (
                      <div className="rounded-xl border border-[#D7C2B9]/85 bg-[#FAF4EC] p-3 flex flex-col gap-2 flex-1">
                        <div className="flex items-start gap-2.5">
                          <div className="w-9 h-9 rounded-lg bg-[#411902] text-[#E6B980] overflow-hidden flex items-center justify-center shrink-0 text-xs font-bold">
                            {selectedOrganiserObj.photoUrl ? (
                              <OptimizedImage
                                src={selectedOrganiserObj.photoUrl}
                                alt={selectedOrganiserObj.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              selectedOrganiserObj.name.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#1D1B17] truncate">
                              {selectedOrganiserObj.name}
                            </p>
                            <p className="text-[11px] text-[#52443D] line-clamp-1">
                              {selectedOrganiserObj.eventsManaged}+ events · {selectedOrganiserObj.city}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#D7C2B9]/55 text-[11px]">
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              eventOrganiserFee > 0 ? 'text-[#A5374F]' : 'text-[#1E6B43]'
                            }`}
                          >
                            {eventOrganiserFee > 0
                              ? `+₹${eventOrganiserFee.toLocaleString('en-IN')} Fee`
                              : 'Complimentary · ₹0'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setInspectedSpecialist({
                                kind: 'organiser',
                                data: selectedOrganiserObj,
                              })
                            }
                            className="inline-flex items-center gap-1 font-semibold text-[#411902] hover:text-[#A5374F] cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View Profile →</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#1E6B43] font-medium px-1">
                        Complimentary · Best available coordinator assigned at ₹0 extra.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Serving Style */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {activeServingStyles.map((item) => {
                  const active = servingStyle === item.style;
                  return (
                    <button
                      key={item.style}
                      type="button"
                      onClick={() => setServingStyle(item.style)}
                      className={`px-4 py-3 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#411902] text-white border-[#411902]'
                          : 'bg-[#FFFDF9] border-[#D7C2B9] text-[#52443D] hover:border-[#411902]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{item.style}</span>
                        {item.perGuestDelta > 0 && (
                          <span
                            className={`font-mono text-[10px] font-semibold ${
                              active ? 'text-[#E6B980]' : 'text-[#A5374F]'
                            }`}
                          >
                            +₹{item.perGuestDelta}/g
                          </span>
                        )}
                      </div>
                      {item.note && (
                        <p
                          className={`text-[11px] mt-1 leading-snug ${
                            active ? 'text-white/75' : 'text-[#85746C]'
                          }`}
                        >
                          {item.note}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Decor Add-ons */}
              <div className="flex flex-col gap-2">
                <p className="text-xs font-bold text-[#411902]">Decor &amp; Stage Enhancements</p>
                <div className="flex flex-wrap gap-2">
                  {activeDecorOptions.map((dec) => {
                    const active = activeSelectedDecor.includes(dec.name);
                    return (
                      <button
                        key={dec.id}
                        type="button"
                        onClick={() => toggleInList(dec.name, setSelectedDecor)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FAF4EC] border-[#A5374F] text-[#A5374F]'
                            : 'bg-white border-[#D7C2B9] text-[#52443D] hover:border-[#411902]'
                        }`}
                      >
                        {dec.name} (+₹{dec.price.toLocaleString('en-IN')})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1 text-xs font-semibold text-[#1D1B17]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={staffRequired}
                    onChange={(e) => setStaffRequired(e.target.checked)}
                    className="w-4 h-4 accent-[#411902]"
                  />
                  <span>
                    Include Uniformed Counter Stewards{' '}
                    <span className="font-mono text-[#A5374F]">
                      (+₹
                      {Math.max(
                        cateringPricing.staffMinCharge,
                        Math.ceil(pricing.safeGuestCount / cateringPricing.staffBatchSize) *
                          cateringPricing.staffPerBatchRate
                      ).toLocaleString('en-IN')}
                      )
                    </span>
                  </span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dryIceBackup}
                    onChange={(e) => setDryIceBackup(e.target.checked)}
                    className="w-4 h-4 accent-[#411902]"
                  />
                  <span>
                    Dry-Ice Cold Chain Backup (−18°C){' '}
                    <span className="font-mono text-[#A5374F]">
                      (+₹{cateringPricing.dryIceCharge.toLocaleString('en-IN')})
                    </span>
                  </span>
                </label>
              </div>

              {/* GATE-TO-STAGE INFRASTRUCTURE, FLOWERS, COUPLE SOFA, LIGHTING, CLIMATE & MEDIA */}
              <div className="pt-5 border-t border-[#D7C2B9]/60 flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#A5374F]">
                      Complete Turnkey Infrastructure · Entry Gate to Couple Stage
                    </p>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-[#1D1B17] mt-0.5">
                      Flowers, Kaleen Carpet, Dulha-Dulhan Sofa, Lighting FX, AC/Cooler, Silent DG &amp; Media
                    </h3>
                  </div>
                  {selectedInfraItems.length > 0 && (
                    <span className="font-mono text-xs font-bold text-[#411902] tabular-nums bg-[#FAF4EC] border border-[#D7C2B9] px-3 py-1 rounded-lg">
                      {selectedInfraItems.length} Selected · +₹{pricing.infraCost.toLocaleString('en-IN')}
                    </span>
                  )}
                </div>

                {/* 6 Category Tabs */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {CATERING_INFRA_CATEGORY_META.map((cat) => {
                    const active = activeInfraCat === cat.id;
                    const countInCat = selectedInfraItems.filter(
                      (it) => it.category === cat.id
                    ).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setActiveInfraCat(cat.id)}
                        className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          active
                            ? 'bg-[#411902] text-white border-[#411902] shadow-xs'
                            : 'bg-[#FFFDF9] border-[#D7C2B9] text-[#52443D] hover:border-[#411902]'
                        }`}
                      >
                        <span className="text-xs font-bold truncate">{cat.shortLabel}</span>
                        {countInCat > 0 && (
                          <span
                            className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums shrink-0 ${
                              active
                                ? 'bg-[#E6B980] text-[#1D140E]'
                                : 'bg-[#FAF4EC] text-[#411902]'
                            }`}
                          >
                            {countInCat}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Active Category Subtitle */}
                <p className="text-xs text-[#52443D] bg-[#FAF4EC] px-3.5 py-2 rounded-lg border border-[#D7C2B9]/50">
                  {CATERING_INFRA_CATEGORY_META.find((c) => c.id === activeInfraCat)?.subtitle}
                </p>

                {/* Options Grid for Active Category */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeInfraCatalog
                    .filter((item) => item.category === activeInfraCat)
                    .map((item) => {
                      const checked = activeSelectedInfraIds.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleInList(item.id, setSelectedInfraIds)}
                          className={`p-4 rounded-xl border text-left flex items-start justify-between gap-3 transition-all cursor-pointer ${
                            checked
                              ? 'bg-[#FAF4EC] border-[#411902] ring-1 ring-[#411902]'
                              : 'bg-[#FFFDF9] border-[#D7C2B9]/80 hover:border-[#411902]/70'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                                checked
                                  ? 'bg-[#411902] text-[#E6B980]'
                                  : 'bg-[#F4ECE1] text-[#411902]'
                              }`}
                            >
                              {renderInfraIcon(item.icon, 'w-4 h-4')}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-[#1D1B17] leading-snug">
                                {item.name}
                              </p>
                              <p className="text-[11px] text-[#52443D] mt-1 leading-snug">
                                {item.designStyle}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5 text-[11px]">
                                <span className="font-mono font-bold text-[#A5374F] tabular-nums">
                                  +₹{item.price.toLocaleString('en-IN')} ({item.unitLabel})
                                </span>
                                {item.materialSpec && (
                                  <span className="text-[#85746C]">· {item.materialSpec}</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                              checked
                                ? 'bg-[#411902] text-white'
                                : 'border border-[#D7C2B9] bg-white'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>

            {/* PARTNER VENUES & BANQUET HALLS */}
            <PartnerVenuesShowcase
              variant="embedded"
              sectionId="catering-partner-venues"
              selectedVenueId={selectedPartnerHall?.venueId}
              selectedHallId={selectedPartnerHall?.hallId}
              preferredEventDate={eventDate}
              actionLabel="Use This Hall"
              onSelectVenue={(selected, space) => {
                setSelectedPartnerHall({
                  venueId: selected.id,
                  venueName: selected.name,
                  venueAddress: selected.address,
                  hallId: space?.id,
                  hallName: space?.name,
                  rentalInr: space?.baseRentalInr,
                  seating: space?.capacitySeating,
                  floating: space?.capacityFloating,
                  areaSqFt: space?.areaSqFt,
                  indoorOutdoor: space?.indoorOutdoor,
                });
                const venueLabel = space
                  ? `${selected.name} — ${space.name}, ${selected.address}`
                  : `${selected.name} — ${selected.address}`;
                setVenue(venueLabel);
                const matchType = venueTypeOptions.find(
                  (vt) =>
                    vt.toLowerCase().includes(selected.venueType.toLowerCase()) ||
                    selected.venueType.toLowerCase().includes(vt.toLowerCase())
                );
                if (matchType) {
                  setVenueType(matchType as NonNullable<BulkInquiry['venueType']>);
                } else if (selected.venueType.toLowerCase().includes('lawn')) {
                  setVenueType('Outdoor Lawn' as NonNullable<BulkInquiry['venueType']>);
                }
                onNotify?.(
                  space
                    ? `Selected "${space.name}" at ${selected.name} — Step 01 updated`
                    : `Venue selected: ${selected.name} — Step 01 updated`
                );
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />

            {/* OWNED EQUIPMENT PHOTOS & LIVE YOUTUBE WORKING DEMOS */}
            <OwnedEquipmentShowcase />

            {/* STEP 4: HOST CONTACT DETAILS */}
            <div className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-6 sm:p-8 flex flex-col gap-5 shadow-xs">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                  Step 04 · Host Details
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1D1B17] mt-1">
                  Confirm Your Contact Details
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#411902] mb-1">
                    Host / Contact Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-sm focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#411902] mb-1">
                    Mobile / WhatsApp No. *
                  </label>
                  <input
                    type="tel"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#411902] mb-1">
                    Email (For Quotation PDF)
                  </label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="host@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-sm focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#411902] mb-1">
                  Event Brief / Theme Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Mention wedding theme colours, custom cake message, VIP table requirements, or tasting session preference..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-sm focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                />
              </div>

              {/* Package Lock, Token Advance Mode & Admin-Safe Legal Policy Disclaimer */}
              <div className="pt-4 border-t border-[#D7C2B9]/60 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#A5374F]" />
                    <h3 className="text-sm font-bold text-[#411902]">
                      Lock Package with {pricing.advancePercent}% Token Advance (₹
                      {pricing.advanceAmount.toLocaleString('en-IN')})
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-[#1E6B43] tabular-nums">
                    Locks Crew + Gate-to-Stage Equipment
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {advancePaymentModeOptions.map((mode) => {
                    const active = advancePaymentMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setAdvancePaymentMode(mode)}
                        className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold text-left transition-all cursor-pointer flex items-center justify-between ${
                          active
                            ? 'bg-[#411902] text-white border-[#411902]'
                            : 'bg-[#FFFDF9] border-[#D7C2B9] text-[#52443D] hover:border-[#411902]'
                        }`}
                      >
                        <span>{mode}</span>
                        {active && <Check className="w-3.5 h-3.5 text-[#E6B980]" />}
                      </button>
                    );
                  })}
                </div>

                <p className="text-xs text-[#52443D] leading-relaxed">
                  {cateringPricing.advanceLockNote}
                </p>

                {/* Editable Legal Disclaimer & Damage Responsibility Clause */}
                <div className="rounded-xl border border-[#D7C2B9] bg-[#FAF4EC] p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#411902]">
                    <ShieldAlert className="w-4 h-4 text-[#A5374F] shrink-0" />
                    <span>{cateringPricing.bookingPolicyTitle}</span>
                  </div>
                  <p className="text-xs text-[#52443D] leading-relaxed whitespace-pre-line">
                    {cateringPricing.damageResponsibilityClause}
                  </p>
                  <label className="flex items-start gap-2.5 pt-2 border-t border-[#D7C2B9]/55 text-xs font-semibold text-[#1D1B17] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={policyAccepted}
                      onChange={(e) => setPolicyAccepted(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-[#411902] shrink-0"
                    />
                    <span>
                      I have read &amp; agree to the Package Lock Terms, Property/Equipment Care Policy, and Damage Responsibility Disclaimer above.
                      {cateringPricing.requirePolicyAcceptance ? ' *' : ''}
                    </span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Right 4 Columns: Bespoke Royal Live Quotation Folio */}
          <aside className="lg:col-span-4 relative overflow-hidden rounded-[26px] bg-gradient-to-b from-[#281A12] via-[#1C120D] to-[#120B07] text-white sticky top-20 flex flex-col shadow-[0_26px_60px_-18px_rgba(24,14,8,0.68)] border border-[#E6B980]/30">
            {/* Top Champagne-Gold Ornamental Hairline */}
            <div
              aria-hidden="true"
              className="h-[3px] w-full"
              style={{
                background:
                  'linear-gradient(90deg, rgba(230,185,128,0.15) 0%, #E6B980 35%, #F8E0B7 50%, #E6B980 65%, rgba(230,185,128,0.15) 100%)',
              }}
            />

            {/* Soft Candlelight Ambient Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full opacity-25 blur-3xl"
              style={{
                background: 'radial-gradient(circle, #F1C98D 0%, transparent 72%)',
              }}
            />

            <div className="relative z-10 p-6 sm:p-7 flex flex-col gap-5">
              {/* Folio Header */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-[#E6B980]">
                    <Crown className="w-3.5 h-3.5 text-[#F1C98D]" />
                    <span>Live Catering Estimate</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-[#E6B980]/25 text-[10px] font-semibold text-[#F5D8A8]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#6EE7B7]" />
                    <span>Instant Quote</span>
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-[26px] leading-tight font-bold text-white tracking-tight">
                    {eventType}
                  </h3>
                  <p className="text-[11px] text-white/60 mt-1">
                    {religionTradition} · {servingStyle} · {venueType}
                  </p>
                </div>

                {/* 3-Cell Sculpted Meta Strip */}
                <div className="grid grid-cols-3 gap-2 pt-0.5">
                  <div className="rounded-xl bg-white/[0.045] border border-[#E6B980]/20 px-2.5 py-2">
                    <span className="text-[9px] uppercase tracking-[0.14em] text-[#E6B980]/80 block">
                      Event Date
                    </span>
                    <span className="font-mono text-[11px] font-bold text-white tabular-nums mt-0.5 block truncate">
                      {formatLuxuryEventDate(eventDate)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white/[0.045] border border-[#E6B980]/20 px-2.5 py-2">
                    <span className="text-[9px] uppercase tracking-[0.14em] text-[#E6B980]/80 block">
                      Gathering
                    </span>
                    <span className="font-mono text-[11px] font-bold text-white tabular-nums mt-0.5 block">
                      {pricing.safeGuestCount} Guests
                    </span>
                  </div>
                  <div className="rounded-xl bg-white/[0.045] border border-[#E6B980]/20 px-2.5 py-2">
                    <span className="text-[9px] uppercase tracking-[0.14em] text-[#E6B980]/80 block">
                      Per Guest
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#F5D8A8] tabular-nums mt-0.5 block">
                      ₹{pricing.effectivePerGuest}
                    </span>
                    <span className="text-[9px] text-white/50 block leading-tight mt-0.5">
                      All-in avg
                    </span>
                  </div>
                </div>
              </div>

              {/* Recessed Itemized Ledger Card */}
              <div className="rounded-2xl bg-white/[0.035] border border-white/[0.08] p-4 flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 text-white/90">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Utensils className="w-3.5 h-3.5 text-[#E6B980]/85 shrink-0" />
                    <span className="truncate">
                      Menu ({pricing.safeGuestCount} × ₹{pricing.effectiveMenuPerGuest})
                    </span>
                  </span>
                  <span className="font-mono font-semibold tabular-nums shrink-0">
                    ₹{pricing.plateSubtotal.toLocaleString('en-IN')}
                  </span>
                </div>

                {activeSelectedFoodMenu.length > 0 && (
                  <div className="flex items-center justify-between gap-2 text-white/85 pt-2 border-t border-white/[0.06]">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Utensils className="w-3.5 h-3.5 text-[#E6B980]/85 shrink-0" />
                      <span className="truncate">
                        Bhojan Food Menu ({activeSelectedFoodMenu.length})
                      </span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums shrink-0 text-[#F5D8A8]">
                      {pricing.foodMenuExtraCost > 0
                        ? `+₹${pricing.foodMenuExtraCost.toLocaleString('en-IN')}`
                        : 'Included'}
                    </span>
                  </div>
                )}

                {selectedDishes.length > 0 && (
                  <div className="flex items-center justify-between gap-2 text-white/80 pt-2 border-t border-white/[0.06]">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Check className="w-3.5 h-3.5 text-[#E6B980]/85 shrink-0" />
                      <span className="truncate">Kitchen Dishes ({selectedDishes.length})</span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums shrink-0 text-[#F5D8A8]">
                      {pricing.extraDishesCount > 0 && pricing.extraDishPerGuest > 0
                        ? `+₹${(pricing.extraDishesCount * pricing.extraDishPerGuest * pricing.safeGuestCount).toLocaleString('en-IN')}`
                        : 'Included'}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 text-white/85 pt-2 border-t border-white/[0.06]">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Flame className="w-3.5 h-3.5 text-[#E6B980]/85 shrink-0" />
                    <span className="truncate">
                      Live Counters ({activeSelectedCounters.length})
                    </span>
                  </span>
                  <span className="font-mono font-semibold tabular-nums shrink-0">
                    ₹{pricing.countersCost.toLocaleString('en-IN')}
                  </span>
                </div>

                {pricing.decorCost > 0 && (
                  <div className="flex items-center justify-between gap-2 text-white/85 pt-2 border-t border-white/[0.06]">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Sparkles className="w-3.5 h-3.5 text-[#E6B980]/85 shrink-0" />
                      <span className="truncate">
                        Decor &amp; Styling ({activeSelectedDecor.length})
                      </span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums shrink-0">
                      ₹{pricing.decorCost.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                {pricing.infraCost > 0 && (
                  <div className="flex items-center justify-between gap-2 text-white/85 pt-2 border-t border-white/[0.06]">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Flower2 className="w-3.5 h-3.5 text-[#E6B980]/85 shrink-0" />
                      <span className="truncate">
                        Gate-to-Stage Setup ({selectedInfraItems.length})
                      </span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums shrink-0">
                      ₹{pricing.infraCost.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                {pricing.staffCost > 0 && (
                  <div className="flex items-center justify-between gap-2 text-white/85 pt-2 border-t border-white/[0.06]">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Users className="w-3.5 h-3.5 text-[#E6B980]/85 shrink-0" />
                      <span className="truncate">
                        Service Staff ({pricing.staffUnits}×)
                      </span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums shrink-0">
                      ₹{pricing.staffCost.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                {pricing.dryIceCost > 0 && (
                  <div className="flex items-center justify-between gap-2 text-white/85 pt-2 border-t border-white/[0.06]">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Snowflake className="w-3.5 h-3.5 text-[#93C5FD] shrink-0" />
                      <span className="truncate">Dry-Ice Cold Chain Backup</span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums shrink-0">
                      ₹{pricing.dryIceCost.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                {pricing.specialistsFeeCost > 0 && (
                  <div className="flex items-center justify-between gap-2 text-white/85 pt-2 border-t border-white/[0.06]">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Award className="w-3.5 h-3.5 text-[#E6B980]/85 shrink-0" />
                      <span className="truncate">Specialist Curation Fees</span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums shrink-0">
                      ₹{pricing.specialistsFeeCost.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                {pricing.discountSavings > 0 && (
                  <div className="mt-1 rounded-xl bg-[#1E6B43]/25 border border-[#6EE7B7]/30 px-3 py-2 flex items-center justify-between gap-2 text-[#8BE0AF] font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Bulk Tier Savings ({pricing.discountPct}%)</span>
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      −₹{pricing.discountSavings.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                {pricing.floorApplied && (
                  <p className="text-[10px] text-[#F5D8A8]/85 pt-1">
                    Minimum catering booking floor (₹
                    {cateringPricing.minQuoteFloor.toLocaleString('en-IN')}) applied.
                  </p>
                )}
              </div>

              {/* Selected Hospitality Team & Handling Crew Strip */}
              {(assignedTeamPreview ||
                selectedPartnerBrand ||
                selectedMasterChef ||
                selectedEventOrganiser ||
                effectiveBookingBlocked) && (
                <div className="rounded-xl bg-[#E6B980]/[0.07] border border-[#E6B980]/20 px-3.5 py-3 flex flex-col gap-1.5 text-[11px] text-white/90">
                  <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#E6B980]">
                    Curated Hospitality &amp; Crew Allocation
                  </p>
                  {assignedTeamPreview ? (
                    <p className="flex items-center gap-2">
                      {renderTeamIcon(assignedTeamPreview.icon, 'w-3.5 h-3.5 text-[#6EE7B7] shrink-0')}
                      <span className="truncate">
                        <span className="text-white/60">Team:</span> {assignedTeamPreview.name}{' '}
                        <span className="font-mono text-[#F5D8A8]">
                          ({assignedTeamPreview.strengthCount} Crew)
                        </span>
                      </span>
                    </p>
                  ) : (
                    <p className="flex items-center gap-2 text-[#FCA5A5]">
                      <PauseCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>All catering teams engaged on {formatLuxuryEventDate(eventDate)}</span>
                    </p>
                  )}
                  {selectedPartnerBrand && (
                    <p className="flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5 text-[#E6B980] shrink-0" />
                      <span className="truncate">
                        <span className="text-white/60">Partner:</span> {selectedPartnerBrand}
                      </span>
                    </p>
                  )}
                  {selectedMasterChef && (
                    <p className="flex items-center gap-2">
                      <ChefHat className="w-3.5 h-3.5 text-[#E6B980] shrink-0" />
                      <span className="truncate">
                        <span className="text-white/60">Chef:</span> {selectedMasterChef}
                      </span>
                    </p>
                  )}
                  {selectedEventOrganiser && (
                    <p className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-[#E6B980] shrink-0" />
                      <span className="truncate">
                        <span className="text-white/60">Organiser:</span> {selectedEventOrganiser}
                      </span>
                    </p>
                  )}
                </div>
              )}

              {/* Sculpted Gold Total & Token Advance Vault */}
              <div className="rounded-2xl bg-gradient-to-br from-[#E6B980]/18 via-[#E6B980]/[0.07] to-transparent border border-[#E6B980]/35 p-4 flex flex-col gap-3">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E6B980]/90 block">
                      Estimated Total
                    </span>
                    <span className="text-[11px] text-white/60 font-mono tabular-nums">
                      ₹{pricing.effectivePerGuest}/guest all-in
                    </span>
                  </div>
                  <span className="font-mono text-[28px] leading-none font-bold text-[#F5D8A8] tabular-nums tracking-tight">
                    ₹{pricing.estimatedQuote.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="pt-2.5 border-t border-[#E6B980]/20 grid grid-cols-2 gap-2 text-[11px]">
                  <div className="flex flex-col">
                    <span className="text-white/55 text-[10px]">
                      {pricing.advancePercent}% Token ({advancePaymentMode})
                    </span>
                    <span className="font-mono font-bold text-white tabular-nums">
                      ₹{pricing.advanceAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex flex-col text-right">
                    <span className="text-white/55 text-[10px]">Balance on Event Day</span>
                    <span className="font-mono font-semibold text-white/80 tabular-nums">
                      ₹{pricing.balanceAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {formError && (
                <p className="rounded-xl bg-[#A5374F]/25 border border-[#F5A8B8]/40 px-3.5 py-2 text-xs text-[#FFD6DF] font-medium">
                  {formError}
                </p>
              )}

              {/* Luminous Champagne-Gold Primary CTA */}
              <button
                type="submit"
                disabled={effectiveBookingBlocked}
                className="group oms-hover-shine w-full py-3.5 px-5 rounded-full bg-gradient-to-r from-[#DFAD6F] via-[#F4D3A1] to-[#DCAA6A] text-[#1D120B] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_12px_28px_-8px_rgba(230,185,128,0.5)] hover:shadow-[0_16px_34px_-8px_rgba(244,211,161,0.65)] hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                <span>
                  {isServicePaused
                    ? 'Catering Desk Temporarily Paused'
                    : isAutoPausedByCapacity
                      ? 'All Teams Engaged on This Date'
                      : 'Confirm & Lock Catering Booking'}
                </span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </button>

              <button
                type="button"
                onClick={handleDownloadLiveEstimatePdf}
                className="w-full py-2.5 px-4 rounded-full border border-[#E6B980]/35 bg-white/[0.06] hover:bg-white/[0.12] text-[#F5D8A8] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save Live Estimate as PDF</span>
              </button>

              {/* Refined Assurance Footer */}
              <div className="flex items-center justify-center gap-4 pt-1 text-[11px] text-white/65 border-t border-white/[0.08]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#E6B980]" />
                  <span>Instant Admin Sync</span>
                </span>
                <span className="text-white/25">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#E6B980]" />
                  <span>Free Menu Tasting</span>
                </span>
              </div>
            </div>
          </aside>
        </form>
      </section>

      {/* CURATED READY-TO-BOOK PACKAGES */}
      {bulkPackages.filter((p) => p.active).length > 0 && (
        <section className="py-14 bg-[#F4ECE1] border-t border-[#D7C2B9]/65">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                Quick-Start Event Packages
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1">
                Ready-Made Catering Packages
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {bulkPackages
                .filter((p) => p.active)
                .map((pkg) => (
                  <article
                    key={pkg.id}
                    className="rounded-2xl bg-white border border-[#D7C2B9]/75 p-6 flex flex-col justify-between gap-4 hover:-translate-y-0.5 hover:shadow-md transition-all"
                  >
                    <div className="flex flex-col gap-2">
                      <p className="text-xs font-semibold text-[#A5374F]">
                        {pkg.savingsBadge} · {pkg.audience}
                      </p>
                      <h3 className="font-display text-xl font-bold text-[#1D1B17]">{pkg.title}</h3>
                      <p className="font-mono text-2xl font-bold text-[#411902] tabular-nums">
                        ₹{pkg.startingPrice.toLocaleString('en-IN')}{' '}
                        <span className="text-xs font-sans font-normal text-[#85746C]">
                          starting
                        </span>
                      </p>
                      <ul className="mt-2 flex flex-col gap-1.5 text-xs text-[#52443D]">
                        {pkg.includes.map((inc) => (
                          <li key={inc} className="flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 text-[#1E6B43] shrink-0 mt-0.5" />
                            <span>{inc}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleApplyReadyPackage(pkg)}
                      className="w-full py-2.5 rounded-full bg-[#411902] text-white text-xs font-bold hover:bg-[#5C2E14] transition-colors cursor-pointer"
                    >
                      Select This Package
                    </button>
                  </article>
                ))}
            </div>
          </div>
        </section>
      )}
      {(onOpenCakeStudio || onOpenDecorGifts) && (
        <section className="py-10 bg-[#FFF8F0] border-t border-[#D7C2B9]/65">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                Complete Your Event Setup
              </p>
              <p className="font-display text-xl font-bold text-[#1D1B17]">
                Need a Bespoke Theme Cake, Party Backdrop, or Return Gifts?
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {onOpenCakeStudio && (
                <button
                  type="button"
                  onClick={onOpenCakeStudio}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                >
                  <Cake className="w-4 h-4" />
                  <span>Open Bespoke Cake Studio</span>
                </button>
              )}
              {onOpenDecorGifts && (
                <button
                  type="button"
                  onClick={() => onOpenDecorGifts('gifts')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#411902]/35 bg-white text-[#411902] text-xs font-semibold cursor-pointer"
                >
                  <Gift className="w-4 h-4" />
                  <span>Decor Gallery &amp; Return Gifts</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Luxury Occasion & Tradition Detail Modals */}
      <OccasionDetailModal
        occasion={inspectedOccasion}
        guestCount={guestCount}
        discountPct={pricing.discountPct}
        isSelected={inspectedOccasion ? eventType === inspectedOccasion.label : false}
        onClose={() => setInspectedOccasion(null)}
        onSelect={(label) => {
          setEventType(label);
          onNotify?.(`${label} selected for your event plan.`);
        }}
      />
      <TraditionDetailModal
        tradition={inspectedTradition}
        isSelected={inspectedTradition ? religionTradition === inspectedTradition.id : false}
        onClose={() => setInspectedTradition(null)}
        onSelect={(id) => {
          setReligionTradition(id);
          onNotify?.(`${id} theme aligned.`);
        }}
      />
      <SpecialistProfileModal
        subject={inspectedSpecialist}
        isSelected={Boolean(inspectedSpecialist)}
        onClose={() => setInspectedSpecialist(null)}
        onSelect={() => setInspectedSpecialist(null)}
      />
    </div>
  );
}
