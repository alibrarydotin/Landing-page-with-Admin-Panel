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
  Droplets,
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
  CateringInfraCategory,
  CateringPartnerBrand,
  CateringPricingConfig,
  CateringTeam,
  CateringTeamIcon,
  CateringTradition,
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
  DEFAULT_CATERING_INFRA_CATALOG,
  calculateCateringEstimate,
  getGuestTierLabel,
  matchReadyPackagePreset,
} from '../../utils/cateringPricing';
import { OptimizedImage } from '../OptimizedImage';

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

const DIETARY_OPTIONS = [
  '100% Pure Veg',
  'Eggless Only',
  'Jain / No-Onion-Garlic Option',
  'Sugar-Free & Diabetic Friendly',
];

const GUEST_PRESETS = [50, 100, 200, 350, 500, 1000];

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

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Step 1: Event basics
  const [eventType, setEventType] = useState(
    prefill?.eventType || activeOccasions[0]?.label || 'Wedding / Shaadi'
  );
  const [religionTradition, setReligionTradition] =
    useState<CateringTradition>('Hindu Tradition');
  const [customTraditionNote, setCustomTraditionNote] = useState('');
  const [guestCount, setGuestCount] = useState<number>(350);
  const [guestInputText, setGuestInputText] = useState<string>('350');
  const [eventDate, setEventDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [eventTime, setEventTime] = useState('19:00');
  const [venue, setVenue] = useState('');
  const [cityArea, setCityArea] = useState<string>(profile.locality || LOCAL_AREAS[0]);
  const [venueType, setVenueType] =
    useState<NonNullable<BulkInquiry['venueType']>>('Banquet Hall');
  const [appliedPackage, setAppliedPackage] = useState<BulkPackage | null>(null);
  const [preferredTeamId, setPreferredTeamId] = useState<string>('');

  // Step 2: Counters, Dishes & Dietary
  const [selectedCounters, setSelectedCounters] = useState<string[]>([
    'Live Artisanal Gelato Cart',
    'Fresh Belgian Waffle Station',
  ]);
  const [selectedDishes, setSelectedDishes] = useState<string[]>([]);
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
    advanceMode?: string;
    teamName?: string;
    teamStrength?: number;
  } | null>(null);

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
    const refId = onSubmitCateringBooking({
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
      venue: `${venue.trim()}, ${cityArea}`,
      cityArea,
      venueType,
      servingStyle,
      menuMix:
        selectedDishes.length > 0
          ? selectedDishes
          : activeSelectedCounters.length > 0
            ? activeSelectedCounters
            : ['Artisanal Gelato Counter'],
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
      selectedMasterChef: selectedMasterChef || undefined,
      selectedEventOrganiser: selectedEventOrganiser || undefined,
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
      notes: notes.trim() || `Point-to-point catering booking for ${eventType} (${religionTradition}).`,
    });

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
      advanceMode: advancePaymentMode,
      teamName: teamToAssign?.name,
      teamStrength: teamToAssign?.strengthCount,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
              {whatsappDigits && (
                <a
                  href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
                    `Hello One More Scoop Catering Desk! Booking Ref: ${submittedRef.id}\nOccasion: ${submittedRef.eventType}${submittedRef.tradition ? ` (${submittedRef.tradition})` : ''}\nDate: ${submittedRef.eventDate}\nGuests: ${submittedRef.guestCount}\nPer Guest Avg: ₹${submittedRef.perGuest}\nEstimated Total: ₹${submittedRef.total.toLocaleString('en-IN')}\nToken Advance (${cateringPricing.advancePercent}%): ₹${submittedRef.advance.toLocaleString('en-IN')} [${submittedRef.advanceMode || 'UPI'}]${submittedRef.infraCount ? `\nGate-to-Stage Infra Selected: ${submittedRef.infraCount} items` : ''}${submittedRef.teamName ? `\nAssigned Team: ${submittedRef.teamName} (${submittedRef.teamStrength ?? ''} Crew)` : ''}`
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

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {activeOccasions.map((occ) => {
                  const active = eventType === occ.label;
                  return (
                    <button
                      key={occ.id}
                      type="button"
                      onClick={() => setEventType(occ.label)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#411902] text-white border-[#411902] shadow-sm'
                          : 'bg-[#FFFDF9] border-[#D7C2B9]/80 text-[#1D1B17] hover:border-[#411902] hover:bg-[#FAF4EC]'
                      }`}
                    >
                      <p className="text-xs font-bold leading-snug">{occ.label}</p>
                      <p
                        className={`text-[11px] font-mono mt-1 tabular-nums ${
                          active ? 'text-[#E6B980]' : 'text-[#85746C]'
                        }`}
                      >
                        ₹{occ.basePerPlate}/guest
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Cultural & Religious Ceremony Style */}
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#411902]">
                    Ceremony Tradition &amp; Gate-to-Stage Theme Alignment
                  </p>
                  <span className="text-[11px] text-[#85746C]">
                    Tailors mandap, gate blooms, seating &amp; dietary protocol
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {CATERING_TRADITIONS.map((trad) => {
                    const active = religionTradition === trad.id;
                    return (
                      <button
                        key={trad.id}
                        type="button"
                        onClick={() => setReligionTradition(trad.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-[#FAF4EC] border-[#411902] ring-1 ring-[#411902]'
                            : 'bg-[#FFFDF9] border-[#D7C2B9]/80 hover:border-[#411902]/70'
                        }`}
                      >
                        <p className="text-xs font-bold text-[#1D1B17]">{trad.label}</p>
                        <p className="text-[11px] text-[#52443D] mt-0.5 leading-snug">
                          {trad.setupNote}
                        </p>
                      </button>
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
                    {GUEST_PRESETS.map((preset) => {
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
                    {LOCAL_AREAS.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                    <option value="Varanasi / Other City">Varanasi / Outstation</option>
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
                    <option value="Banquet Hall">Banquet Hall</option>
                    <option value="Lawn / Outdoor">Lawn / Outdoor</option>
                    <option value="Home / Terrace">Home / Terrace</option>
                    <option value="Office / Campus">Office / Campus</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#411902] mb-1">
                  Venue Name &amp; Landmark *
                </label>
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
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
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

              {/* Pick Specific Signature Dishes */}
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#411902] flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-[#A5374F]" />
                    <span>Include Specific Dishes from Our Kitchen (Optional)</span>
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
                  {DIETARY_OPTIONS.map((opt) => {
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

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[#411902] mb-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#A5374F]" />
                    <span>Collaborating Catering Partner</span>
                  </label>
                  <select
                    value={selectedPartnerBrand}
                    onChange={(e) => setSelectedPartnerBrand(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                  >
                    <option value="">One More Scoop Direct Team</option>
                    {activePartners.map((b) => (
                      <option key={b.id} value={b.brandName}>
                        {b.brandName} ({b.partnershipTier})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[#411902] mb-1.5">
                    <ChefHat className="w-3.5 h-3.5 text-[#A5374F]" />
                    <span>Preferred Master Chef</span>
                  </label>
                  <select
                    value={selectedMasterChef}
                    onChange={(e) => setSelectedMasterChef(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                  >
                    <option value="">Any Available Executive Chef</option>
                    {activeChefs.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} — {c.experienceYears} yrs
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[#411902] mb-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#A5374F]" />
                    <span>Event Organiser / Handler</span>
                  </label>
                  <select
                    value={selectedEventOrganiser}
                    onChange={(e) => setSelectedEventOrganiser(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                  >
                    <option value="">Auto-Assign Best Handler</option>
                    {activeOrganisers.map((o) => (
                      <option key={o.id} value={o.name}>
                        {o.name} ({o.eventsManaged}+ events)
                      </option>
                    ))}
                  </select>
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
                  {(
                    [
                      'UPI Advance Lock',
                      'Card / NetBanking',
                      'Cash Token at Outlet',
                    ] as const
                  ).map((mode) => {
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

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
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
    </div>
  );
}
