import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SlowMoVideoPlayer } from '../components/CinematicHeroCarousel';
import { AdminCateringOptionsStudio } from '../components/catering/AdminCateringOptionsStudio';
import { AdminFoodMenuStudio } from '../components/catering/AdminFoodMenuStudio';
import { AdminOccasionTraditionStudio } from '../components/catering/AdminOccasionTraditionStudio';
import { ImageUrlInputBar } from '../components/common/ImageUrlInputBar';
import { EventFunctionsManager } from '../components/events/EventFunctionsManager';
import { WeddingInvitesAdminTab } from '../components/invites/WeddingInvitesAdminTab';
import { OrderDateTimeBadge } from '../components/OrderDateTimeBadge';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import {
  IMG_DECOR_ARCH_NEON,
  IMG_DECOR_KIT,
  IMG_DECOR_TABLE_TOPPER,
  IMG_GIFT_CELEBRATION,
  IMG_GIFT_STUDENT_EDU,
} from '../data/extendedSeedData';
import { IMG_EVENT_CART } from '../data/seedData';
import {
  convertEnquiryToEventProject,
  refreshEventProjects,
  saveCustomerEnquiry,
  saveEventProject,
  subscribeEnquiries,
  subscribeEventProjects,
  syncPublicInboxToEnquiries,
  updateEnquiryStatus,
} from '../services/eventManagementService';
import {
  BulkInquiry,
  BulkPackage,
  CatalogVariantOption,
  CateringInfraCategory,
  CateringPricingConfig,
  CateringTeam,
  CateringTeamIcon,
  CustomerEnquiryDoc,
  CustomerEnquiryStatus,
  DecorCategory,
  EventDecorItem,
  EventProjectDoc,
  GiftAgeGroup,
  GiftCatalogItem,
  GiftCategory,
  GiftOccasion,
  OrganizedEvent,
  StorefrontServiceStatus,
} from '../types/oms';
import {
  evaluateDateTeamAvailability,
  findNextAvailableCateringDate,
  resolveCateringTeams,
} from '../utils/cateringCapacity';
import {
  CATERING_INFRA_CATEGORY_META,
  DEFAULT_CATERING_INFRA_CATALOG,
  calculateCateringEstimate,
  getGuestTierLabel,
  resolveCateringPricingConfig,
} from '../utils/cateringPricing';
import { uploadCatalogueMediaFile } from '../services/masterCatalogueService';
import {
  validateAndProcessEventVideo,
} from '../utils/imageUpload';
import {
  downloadCateringEstimatePdf,
  downloadCateringMaterialPrepPdf,
} from '../utils/cateringPdfEngine';
import { downloadBulkEventsA4ReportPdf } from '../utils/pdfReportEngine';
import { resolveStorefrontServices } from '../utils/serviceControls';

const DECOR_CATEGORIES: DecorCategory[] = [
  'Balloon & Arch Setups',
  'Backdrops & Neon',
  'Cake Toppers & Candles',
  'Table Styling & Props',
  'Complete Theme Kits',
];

const GIFT_CATEGORIES: GiftCategory[] = [
  'Educational & STEM Kits',
  'Student Study & Stationery',
  'Art & Creative Kits',
  'Gourmet Choco & Gelato Hampers',
  'Personalized Keepsakes',
  'Return Gift Packs',
];

const GIFT_OCCASIONS: GiftOccasion[] = [
  'Birthday',
  'Student & Academic',
  'Anniversary',
  'Wedding & Engagement',
  'Baby Shower',
  'Housewarming',
  'Corporate & Return Gift',
];

const GIFT_AGE_GROUPS: GiftAgeGroup[] = [
  'Kids (1-5 yrs)',
  'Junior (6-10 yrs)',
  'Tweens & Teens (11-17 yrs)',
  'Young Adults (18-25 yrs)',
  'Adults & Parents (26-50 yrs)',
  'Seniors (50+ yrs)',
  'All Ages',
];

function parseVariantLines(text: string): CatalogVariantOption[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [rawLabel, rawDelta] = line.split('|');
      const label = (rawLabel ?? '').trim();
      const parsedDelta = Number(String(rawDelta ?? '0').replace(/[^\d.-]/g, ''));
      return {
        label: label || 'Standard Option',
        priceDelta: Number.isFinite(parsedDelta) ? Math.max(0, Math.round(parsedDelta)) : 0,
      };
    });
}

function formatVariantLines(variants?: CatalogVariantOption[]): string {
  if (!variants || variants.length === 0) return '';
  return variants.map((v) => `${v.label} | ${v.priceDelta}`).join('\n');
}

const DIETARY_CATERING_OPTIONS = [
  '100% Pure Veg',
  'Eggless Only',
  'Jain / No-Onion-Garlic Option',
  'Sugar-Free & Diabetic Friendly',
];

function getOccasionIcon(eventType: string): string {
  const lower = eventType.toLowerCase();
  if (lower.includes('birthday')) return 'cake';
  if (lower.includes('wedding') || lower.includes('anniversary') || lower.includes('engagement')) {
    return 'favorite';
  }
  if (lower.includes('office') || lower.includes('corporate')) return 'business_center';
  if (lower.includes('baby')) return 'child_friendly';
  if (lower.includes('house')) return 'home';
  return 'celebration';
}

const TEAM_ICON_OPTIONS: {
  value: CateringTeamIcon;
  label: string;
  material: string;
}[] = [
  { value: 'crown', label: 'Royal Crown', material: 'workspace_premium' },
  { value: 'flame', label: 'Live Station Flame', material: 'local_fire_department' },
  { value: 'sparkles', label: 'Celebration Spark', material: 'auto_awesome' },
  { value: 'chef', label: 'Culinary Chef', material: 'restaurant' },
  { value: 'truck', label: 'Mobile Fleet', material: 'local_shipping' },
  { value: 'award', label: 'Signature Guild', material: 'verified' },
];

function getTeamMaterialIcon(icon: CateringTeamIcon): string {
  return TEAM_ICON_OPTIONS.find((opt) => opt.value === icon)?.material || 'groups';
}

export function BulkEventsScreen() {
  const { userProfile, firebaseUser } = useAuth();
  const {
    outlets,
    selectedOutletId,
    settings,
    updateSettings,
    bulkInquiries,
    bulkPackages,
    cateringPricing,
    cateringTeams,
    addCateringTeam,
    updateCateringTeam,
    toggleCateringTeamActive,
    deleteCateringTeam,
    assignTeamToBulkInquiry,
    updateCateringPricing,
    resetCateringPricing,
    organizedEvents,
    decorItems,
    giftItems,
    updateBulkInquiryStatus,
    addBulkInquiry,
    deleteBulkInquiry,
    updateBulkPackagePrice,
    toggleBulkPackageActive,
    addBulkPackage,
    updateBulkPackage,
    deleteBulkPackage,
    toggleEventPublished,
    addOrganizedEvent,
    updateOrganizedEvent,
    deleteOrganizedEvent,
    addDecorItem,
    updateDecorItem,
    deleteDecorItem,
    toggleDecorItemAvailable,
    toggleDecorItemFeatured,
    addGiftItem,
    updateGiftItem,
    deleteGiftItem,
    toggleGiftItemAvailable,
    toggleGiftItemFeatured,
    bulkEventsTab,
    setBulkEventsTab,
    setActiveModule,
    showToast,
  } = useOms();

  const tab = bulkEventsTab;
  const setTab = setBulkEventsTab;
  const [exportingPdf, setExportingPdf] = useState(false);

  // Master Enquiries & Multi-Function Event Projects State
  const [masterEnquiries, setMasterEnquiries] = useState<CustomerEnquiryDoc[]>([]);
  const [eventProjects, setEventProjects] = useState<EventProjectDoc[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [enquirySearch, setEnquirySearch] = useState('');
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState<'ALL' | CustomerEnquiryStatus>('ALL');
  const [showNewMasterEnquiryForm, setShowNewMasterEnquiryForm] = useState(false);
  const [newEnqForm, setNewEnqForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    eventTitle: '',
    eventType: 'Wedding',
    eventStartDate: new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10),
    venueText: '',
    estimatedGuestCount: 250,
    estimatedTotalInr: 150000,
    notes: '',
  });
  const [showNewProjectForm, setShowNewProjectForm] = useState(false);
  const [refreshingProjects, setRefreshingProjects] = useState(false);
  const [newProjForm, setNewProjForm] = useState({
    title: '',
    eventType: 'Wedding',
    clientName: '',
    clientPhone: '',
    clientEmail: '',
    startDate: new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10),
    primaryVenueName: '',
    totalEstimatedGuests: 300,
    targetBudgetInr: 250000,
  });

  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  useEffect(() => {
    void syncPublicInboxToEnquiries().then((count) => {
      if (count > 0) {
        showToastRef.current(`Synced ${count} new storefront visitor enquiries into Inbox.`);
      }
    });
    const u1 = subscribeEnquiries({}, setMasterEnquiries);
    const u2 = subscribeEventProjects({}, setEventProjects);
    return () => {
      u1();
      u2();
    };
  }, []);

  const resolvedTeams = useMemo(() => resolveCateringTeams(cateringTeams), [cateringTeams]);
  const activeTeamsList = useMemo(
    () => resolvedTeams.filter((t) => t.active),
    [resolvedTeams]
  );
  const totalCrewStrength = useMemo(
    () => activeTeamsList.reduce((sum, t) => sum + t.strengthCount, 0),
    [activeTeamsList]
  );

  const cateringServiceControl = useMemo(
    () => resolveStorefrontServices(settings).find((svc) => svc.id === 'svc-catering'),
    [settings]
  );

  const upcomingDateGroups = useMemo(() => {
    const activeDates = Array.from(
      new Set(
        bulkInquiries
          .filter((inq) => inq.status !== 'Completed' && inq.eventDate)
          .map((inq) => inq.eventDate)
      )
    ).sort();

    return activeDates.map((dateIso) => {
      const availability = evaluateDateTeamAvailability(dateIso, resolvedTeams, bulkInquiries);
      const totalGuests = availability.dateBookings.reduce(
        (sum, b) => sum + (b.guestCountNumber || 0),
        0
      );
      return { dateIso, availability, totalGuests };
    });
  }, [bulkInquiries, resolvedTeams]);

  const fullOrConflictDatesCount = useMemo(
    () =>
      upcomingDateGroups.filter(
        (g) => g.availability.isDateFull || g.availability.isOverCapacity
      ).length,
    [upcomingDateGroups]
  );

  const handleToggleGlobalCateringPause = () => {
    const resolvedServices = resolveStorefrontServices(settings);
    const current = resolvedServices.find((s) => s.id === 'svc-catering');
    const nextStatus: StorefrontServiceStatus =
      current?.status === 'inactive' ? 'active' : 'inactive';
    const nextServices = resolvedServices.map((s) =>
      s.id === 'svc-catering'
        ? {
            ...s,
            status: nextStatus,
            suspendReason:
              nextStatus === 'inactive'
                ? cateringPricing.teamsFullPauseMessage ||
                  s.suspendReason ||
                  'All One More Scoop catering teams are currently engaged.'
                : s.suspendReason,
            resumeLabel:
              nextStatus === 'inactive'
                ? cateringPricing.teamsFullResumeHint || s.resumeLabel
                : s.resumeLabel,
          }
        : s
    );
    updateSettings({ ...settings, storefrontServices: nextServices });
    showToast(
      nextStatus === 'inactive'
        ? 'Storefront Catering Booking Paused globally'
        : 'Storefront Catering Booking Resumed Live'
    );
  };

  const activeOutlet =
    selectedOutletId === 'all'
      ? outlets[0]
      : outlets.find((o) => o.id === selectedOutletId) ?? outlets[0];

  const handleExportEventsPdf = async () => {
    setExportingPdf(true);
    try {
      const res = await downloadBulkEventsA4ReportPdf({
        inquiries: bulkInquiries,
        decorItems,
        settings,
        outlet: activeOutlet,
        preparedBy: userProfile?.displayName || 'Store Admin',
      });
      showToast(`Saved Catering & Events A4 PDF: ${res.filename}`);
    } catch {
      showToast('Unable to generate Catering & Events A4 PDF right now');
    } finally {
      setExportingPdf(false);
    }
  };

  // Catering Rate Card draft & simulator (point-to-point synced with Storefront)
  const [pricingDraft, setPricingDraft] = useState<CateringPricingConfig>(cateringPricing);
  const [activeAdminInfraCat, setActiveAdminInfraCat] =
    useState<CateringInfraCategory>('entry-gate');
  useEffect(() => {
    setPricingDraft(cateringPricing);
  }, [cateringPricing]);

  const hasUnsavedPricingChanges = useMemo(
    () => JSON.stringify(pricingDraft) !== JSON.stringify(cateringPricing),
    [pricingDraft, cateringPricing]
  );

  const [simOccasion, setSimOccasion] = useState<string>(
    cateringPricing.occasions[0]?.label || 'Wedding / Shaadi'
  );
  const [simGuests, setSimGuests] = useState<number>(350);
  const [simCountersCount, setSimCountersCount] = useState<number>(2);
  const [simDecorCount, setSimDecorCount] = useState<number>(1);
  const [simStaff, setSimStaff] = useState<boolean>(true);
  const [simDryIce, setSimDryIce] = useState<boolean>(true);

  const simEstimate = useMemo(() => {
    const activeCounters = pricingDraft.liveCounters
      .filter((c) => c.active)
      .slice(0, Math.max(0, simCountersCount))
      .map((c) => c.name);
    const activeDecor = pricingDraft.decorAddons
      .filter((d) => d.active)
      .slice(0, Math.max(0, simDecorCount))
      .map((d) => d.name);
    return calculateCateringEstimate(
      {
        eventType: simOccasion,
        guestCount: simGuests,
        servingStyle: pricingDraft.servingStyles.find((s) => s.active)?.style || 'Live Counter Service',
        selectedCounters: activeCounters,
        selectedDecor: activeDecor,
        staffRequired: simStaff,
        dryIceBackup: simDryIce,
      },
      pricingDraft
    );
  }, [pricingDraft, simOccasion, simGuests, simCountersCount, simDecorCount, simStaff, simDryIce]);

  // Inline quote edit on Tab 1
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  const [quoteDraft, setQuoteDraft] = useState<string>('');

  // Inquiry modal
  const [showInquiryModal, setShowInquiryModal] = useState(false);
  const [inqName, setInqName] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqType, setInqType] = useState(
    cateringPricing.occasions.find((o) => o.active)?.label || 'Birthday Party'
  );
  const [inqGuestCount, setInqGuestCount] = useState<number>(100);
  const [inqDate, setInqDate] = useState('2026-12-26');
  const [inqTime, setInqTime] = useState('19:00');
  const [inqVenue, setInqVenue] = useState('');
  const [inqVenueType, setInqVenueType] = useState<BulkInquiry['venueType']>('Banquet Hall');
  const [inqServingStyle, setInqServingStyle] =
    useState<BulkInquiry['servingStyle']>('Live Counter Service');
  const [inqCounters, setInqCounters] = useState<string[]>([
    cateringPricing.liveCounters[0]?.name || 'Live Artisanal Gelato Cart',
    cateringPricing.liveCounters[1]?.name || 'Fresh Belgian Waffle Station',
  ]);
  const [inqDecorAddons, setInqDecorAddons] = useState<string[]>([
    cateringPricing.decorAddons[0]?.name || 'Branded Logo Balloon Arch',
  ]);
  const [inqDietary, setInqDietary] = useState<string[]>(['100% Pure Veg', 'Eggless Only']);
  const [inqStaff, setInqStaff] = useState(true);
  const [inqDryIce, setInqDryIce] = useState(true);
  const [inqAutoQuote, setInqAutoQuote] = useState(true);
  const [inqQuote, setInqQuote] = useState('14500');
  const [inqNotes, setInqNotes] = useState('');
  const [inqTeamId, setInqTeamId] = useState<string>('');

  const inqDateAvailability = useMemo(
    () => evaluateDateTeamAvailability(inqDate, resolvedTeams, bulkInquiries, inqGuestCount),
    [inqDate, resolvedTeams, bulkInquiries, inqGuestCount]
  );

  // Team Management Modal state
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState<CateringTeam | null>(null);
  const [teamName, setTeamName] = useState('');
  const [teamCaptain, setTeamCaptain] = useState('');
  const [teamStrength, setTeamStrength] = useState('6');
  const [teamMaxGuests, setTeamMaxGuests] = useState('450');
  const [teamSpecialty, setTeamSpecialty] = useState('');
  const [teamIcon, setTeamIcon] = useState<CateringTeamIcon>('sparkles');
  const [teamActive, setTeamActive] = useState(true);

  const openAddTeam = () => {
    setEditingTeam(null);
    setTeamName('');
    setTeamCaptain('');
    setTeamStrength('6');
    setTeamMaxGuests('400');
    setTeamSpecialty('Live Artisanal Gelato, Belgian Waffles & Cold-Chain Service');
    setTeamIcon('sparkles');
    setTeamActive(true);
    setShowTeamModal(true);
  };

  const openEditTeam = (team: CateringTeam) => {
    setEditingTeam(team);
    setTeamName(team.name);
    setTeamCaptain(team.captainName);
    setTeamStrength(String(team.strengthCount));
    setTeamMaxGuests(String(team.maxGuestCapacity));
    setTeamSpecialty(team.specialty);
    setTeamIcon(team.icon);
    setTeamActive(team.active);
    setShowTeamModal(true);
  };

  const handleSaveTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) return;
    const payload: Omit<CateringTeam, 'id'> = {
      name: teamName.trim(),
      captainName: teamCaptain.trim() || 'Senior Event Captain',
      strengthCount: Math.max(1, Math.min(50, Math.round(Number(teamStrength) || 4))),
      maxGuestCapacity: Math.max(25, Math.min(10000, Math.round(Number(teamMaxGuests) || 300))),
      specialty: teamSpecialty.trim() || 'Full Live Counter & Dessert Catering',
      icon: teamIcon,
      active: teamActive,
    };
    if (editingTeam) {
      updateCateringTeam({ ...payload, id: editingTeam.id });
    } else {
      addCateringTeam(payload);
    }
    setShowTeamModal(false);
  };

  const modalEstimate = useMemo(
    () =>
      calculateCateringEstimate(
        {
          eventType: inqType,
          guestCount: inqGuestCount,
          servingStyle: inqServingStyle || 'Live Counter Service',
          selectedCounters: inqCounters,
          selectedDecor: inqDecorAddons,
          staffRequired: inqStaff,
          dryIceBackup: inqDryIce,
        },
        cateringPricing
      ),
    [inqType, inqGuestCount, inqServingStyle, inqCounters, inqDecorAddons, inqStaff, inqDryIce, cateringPricing]
  );

  useEffect(() => {
    if (inqAutoQuote) {
      setInqQuote(String(modalEstimate.estimatedQuote));
    }
  }, [inqAutoQuote, modalEstimate.estimatedQuote]);

  // Package modal
  const [editingPkg, setEditingPkg] = useState<BulkPackage | null>(null);
  const [showPkgModal, setShowPkgModal] = useState(false);
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgAudience, setPkgAudience] = useState('');
  const [pkgBadge, setPkgBadge] = useState('20% Event Savings');
  const [pkgPrice, setPkgPrice] = useState('5999');
  const [pkgIncludesText, setPkgIncludesText] = useState('');

  // Decor Store modal
  const [editingDecor, setEditingDecor] = useState<EventDecorItem | null>(null);
  const [showDecorModal, setShowDecorModal] = useState(false);
  const [decorName, setDecorName] = useState('');
  const [decorCategory, setDecorCategory] = useState<DecorCategory>('Complete Theme Kits');
  const [decorOccasion, setDecorOccasion] = useState('Birthday');
  const [decorMrp, setDecorMrp] = useState('899');
  const [decorPrice, setDecorPrice] = useState('699');
  const [decorStock, setDecorStock] = useState('20');
  const [decorUnit, setDecorUnit] = useState('1 Complete Kit');
  const [decorDesc, setDecorDesc] = useState('');
  const [decorIncludesText, setDecorIncludesText] = useState('');
  const [decorVariantsText, setDecorVariantsText] = useState('');
  const [decorFeatured, setDecorFeatured] = useState(false);
  const [decorImage, setDecorImage] = useState<string | undefined>(IMG_DECOR_KIT);
  const [isDraggingDecorPhoto, setIsDraggingDecorPhoto] = useState(false);
  const [uploadingDecorPhoto, setUploadingDecorPhoto] = useState(false);
  const decorFileRef = useRef<HTMLInputElement | null>(null);

  // Gift & Educational Store modal
  const [editingGift, setEditingGift] = useState<GiftCatalogItem | null>(null);
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [giftName, setGiftName] = useState('');
  const [giftCategory, setGiftCategory] = useState<GiftCategory>('Educational & STEM Kits');
  const [giftOccasions, setGiftOccasions] = useState<GiftOccasion[]>(['Birthday', 'Student & Academic']);
  const [giftAgeGroups, setGiftAgeGroups] = useState<GiftAgeGroup[]>([
    'Junior (6-10 yrs)',
    'Tweens & Teens (11-17 yrs)',
  ]);
  const [giftIsEducational, setGiftIsEducational] = useState(true);
  const [giftIsStudentRec, setGiftIsStudentRec] = useState(true);
  const [giftMrp, setGiftMrp] = useState('1149');
  const [giftPrice, setGiftPrice] = useState('899');
  const [giftStock, setGiftStock] = useState('18');
  const [giftUnit, setGiftUnit] = useState('1 Gift Box');
  const [giftDesc, setGiftDesc] = useState('');
  const [giftHighlightsText, setGiftHighlightsText] = useState('');
  const [giftVariantsText, setGiftVariantsText] = useState('');
  const [giftFeatured, setGiftFeatured] = useState(true);
  const [giftImage, setGiftImage] = useState<string | undefined>(IMG_GIFT_STUDENT_EDU);
  const [isDraggingGiftQuick, setIsDraggingGiftQuick] = useState(false);
  const [isDraggingGiftModalPhoto, setIsDraggingGiftModalPhoto] = useState(false);
  const [uploadingGiftPhoto, setUploadingGiftPhoto] = useState(false);
  const giftFileRef = useRef<HTMLInputElement | null>(null);
  const giftQuickFileRef = useRef<HTMLInputElement | null>(null);

  // Event Reel modal
  const [editingEvent, setEditingEvent] = useState<OrganizedEvent | null>(null);
  const [showEventModal, setShowEventModal] = useState(false);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtSubtitle, setEvtSubtitle] = useState('');
  const [evtVenue, setEvtVenue] = useState('');
  const [evtGuests, setEvtGuests] = useState('100 Guests');
  const [evtTag, setEvtTag] = useState('Birthday Celebration');
  const [evtHighlights, setEvtHighlights] = useState('6 Gelato Flavours · Branded Balloon Arch');
  const [evtClientName, setEvtClientName] = useState('');
  const [evtFeedback, setEvtFeedback] = useState('');
  const [evtRating, setEvtRating] = useState('5');
  const [evtImage, setEvtImage] = useState<string>(IMG_EVENT_CART);
  const [uploadingEventPhoto, setUploadingEventPhoto] = useState(false);
  const [evtVideoUrl, setEvtVideoUrl] = useState<string | undefined>(undefined);
  const [evtVideoRate, setEvtVideoRate] = useState<number>(1.0);
  const [evtVideoMeta, setEvtVideoMeta] = useState<string | undefined>(undefined);
  const evtFileRef = useRef<HTMLInputElement | null>(null);
  const evtVideoFileRef = useRef<HTMLInputElement | null>(null);

  const NEXT_STATUS: Record<BulkInquiry['status'], BulkInquiry['status'] | null> = {
    'New Inquiry': 'Quoted',
    Quoted: 'Confirmed',
    Confirmed: 'Completed',
    Completed: null,
  };

  const toggleItemInList = (
    val: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  };

  const handleCreateInquiry = (e: React.FormEvent) => {
    e.preventDefault();
    const finalQuote = Math.max(1000, Number(inqQuote) || modalEstimate.estimatedQuote);
    const advPct = cateringPricing.advancePercent;
    const finalAdvance = Math.round((finalQuote * advPct) / 100);
    const finalEffectivePerGuest = Math.round(finalQuote / modalEstimate.safeGuestCount);
    const chosenTeam = inqTeamId ? resolvedTeams.find((t) => t.id === inqTeamId) : undefined;
    addBulkInquiry({
      contactName: inqName.trim(),
      contactPhone: inqPhone.trim(),
      eventType: inqType,
      guestTier: getGuestTierLabel(modalEstimate.safeGuestCount, cateringPricing),
      guestCountNumber: modalEstimate.safeGuestCount,
      eventDate: inqDate,
      eventTime: inqTime,
      venue: inqVenue.trim() || 'Renukoot',
      venueType: inqVenueType,
      servingStyle: inqServingStyle,
      menuMix: inqCounters.length > 0 ? inqCounters : ['Ice Cream Tubs', 'Celebration Cakes'],
      liveCounters: inqCounters,
      decorAddons: inqDecorAddons,
      dietaryPrefs: inqDietary,
      staffRequired: inqStaff,
      dryIceBackup: inqDryIce,
      assignedTeamId: chosenTeam?.id,
      assignedTeamName: chosenTeam?.name,
      assignedTeamStrength: chosenTeam?.strengthCount,
      perGuestBaseRate: modalEstimate.effectiveMenuPerGuest,
      effectivePerGuest: finalEffectivePerGuest,
      plateSubtotal: modalEstimate.plateSubtotal,
      countersCost: modalEstimate.countersCost,
      decorCost: modalEstimate.decorCost,
      staffCost: modalEstimate.staffCost,
      dryIceCost: modalEstimate.dryIceCost,
      discountPct: modalEstimate.discountPct,
      discountSavings: modalEstimate.discountSavings,
      advancePercent: advPct,
      advanceAmount: finalAdvance,
      notes: inqNotes.trim() || 'Full catering setup requested.',
      estimatedQuote: finalQuote,
    });
    setInqName('');
    setInqPhone('');
    setInqVenue('');
    setInqNotes('');
    setInqTeamId('');
    setInqAutoQuote(true);
    setShowInquiryModal(false);
  };

  const openAddPackage = () => {
    setEditingPkg(null);
    setPkgTitle('');
    setPkgAudience('50 – 100 Guests · Family Celebrations');
    setPkgBadge('20% Catering Savings');
    setPkgPrice('8999');
    setPkgIncludesText(
      '6× 500ml Artisanal Gelato Flavours\nLive Waffle & Brownie Counter\nMatching Pastel Balloon Arch'
    );
    setShowPkgModal(true);
  };

  const openEditPackage = (pkg: BulkPackage) => {
    setEditingPkg(pkg);
    setPkgTitle(pkg.title);
    setPkgAudience(pkg.audience);
    setPkgBadge(pkg.savingsBadge);
    setPkgPrice(String(pkg.startingPrice));
    setPkgIncludesText(pkg.includes.join('\n'));
    setShowPkgModal(true);
  };

  const handleSavePackage = (e: React.FormEvent) => {
    e.preventDefault();
    const includes = pkgIncludesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const payload = {
      title: pkgTitle.trim(),
      audience: pkgAudience.trim() || 'Custom Event Package',
      savingsBadge: pkgBadge.trim() || 'Special Rate',
      startingPrice: Math.max(500, Number(pkgPrice) || 4999),
      includes: includes.length > 0 ? includes : ['Custom Catering Selection'],
      active: editingPkg ? editingPkg.active : true,
    };
    if (editingPkg) {
      updateBulkPackage({ ...payload, id: editingPkg.id });
    } else {
      addBulkPackage(payload);
    }
    setShowPkgModal(false);
  };

  const openAddDecor = () => {
    setEditingDecor(null);
    setDecorName('');
    setDecorCategory('Complete Theme Kits');
    setDecorOccasion('Birthday');
    setDecorMrp('899');
    setDecorPrice('699');
    setDecorStock('20');
    setDecorUnit('1 Complete Kit');
    setDecorDesc('');
    setDecorIncludesText('Metallic Balloon Garland\nLED Fairy Light Curtain\nMatching Cake Topper');
    setDecorVariantsText('Standard Home Kit | 0\nDeluxe Grand Backdrop | 400');
    setDecorFeatured(false);
    setDecorImage(IMG_DECOR_KIT);
    setShowDecorModal(true);
  };

  const openEditDecor = (d: EventDecorItem) => {
    setEditingDecor(d);
    setDecorName(d.name);
    setDecorCategory(d.category ?? 'Complete Theme Kits');
    setDecorOccasion(d.occasion);
    setDecorMrp(d.mrp && d.mrp > d.price ? String(d.mrp) : '');
    setDecorPrice(String(d.price));
    setDecorStock(String(d.stockQty));
    setDecorUnit(d.unit);
    setDecorDesc(d.description);
    setDecorIncludesText((d.includesList ?? []).join('\n'));
    setDecorVariantsText(formatVariantLines(d.variants));
    setDecorFeatured(Boolean(d.featured));
    setDecorImage(d.image);
    setShowDecorModal(true);
  };

  const processDecorImageFile = async (file: File) => {
    setUploadingDecorPhoto(true);
    try {
      const cloudUrl = await uploadCatalogueMediaFile(file, 'items', {
        forceFreshUpload: true,
        sectionTitle: 'Decoration & Party Supplies',
        itemTitle: decorName.trim() || decorCategory || 'Decoration Item',
      });
      setDecorImage(cloudUrl);
      showToast('Decoration photo uploaded to ImageKit Cloud ✓');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloud upload failed — check ImageKit settings');
    } finally {
      setUploadingDecorPhoto(false);
    }
  };

  const handleDecorImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processDecorImageFile(file);
  };

  const handleSaveDecor = (e: React.FormEvent) => {
    e.preventDefault();
    const includesList = decorIncludesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const variants = parseVariantLines(decorVariantsText);
    const offerPrice = Math.max(49, Number(decorPrice) || 499);
    const rawMrp = Number(decorMrp);
    const validMrp = Number.isFinite(rawMrp) && rawMrp > offerPrice ? Math.round(rawMrp) : 0;
    const payload = {
      name: decorName.trim(),
      category: decorCategory,
      occasion: decorOccasion.trim() || 'All Parties',
      mrp: validMrp,
      price: offerPrice,
      stockQty: Math.max(0, Number(decorStock) || 10),
      unit: decorUnit.trim() || '1 Pack',
      description: decorDesc.trim() || 'Curated event decoration supply ready for instant dispatch.',
      includesList: includesList.length > 0 ? includesList : undefined,
      variants: variants.length > 0 ? variants : undefined,
      featured: decorFeatured,
      image: decorImage,
      galleryImages: decorImage ? [decorImage] : undefined,
      available: editingDecor ? editingDecor.available : true,
    };
    if (editingDecor) {
      updateDecorItem({ ...editingDecor, ...payload });
    } else {
      addDecorItem(payload);
    }
    setShowDecorModal(false);
  };

  const openAddGift = (preloadedImage?: string) => {
    const safePreloaded = typeof preloadedImage === 'string' ? preloadedImage : undefined;
    setEditingGift(null);
    setGiftName('');
    setGiftCategory('Educational & STEM Kits');
    setGiftOccasions(['Birthday', 'Student & Academic']);
    setGiftAgeGroups(['Junior (6-10 yrs)', 'Tweens & Teens (11-17 yrs)']);
    setGiftIsEducational(true);
    setGiftIsStudentRec(true);
    setGiftMrp('1149');
    setGiftPrice('899');
    setGiftStock('18');
    setGiftUnit('1 Gift Box');
    setGiftDesc('');
    setGiftHighlightsText('STEM / Learning Activity Kit\nArtisanal Eggless Chocolate Treat\nGreeting Card Included');
    setGiftVariantsText('Standard Gift Box | 0\nDeluxe + Engraved Name Tag | 200');
    setGiftFeatured(true);
    setGiftImage(safePreloaded || IMG_GIFT_STUDENT_EDU);
    setShowGiftModal(true);
  };

  const openEditGift = (g: GiftCatalogItem) => {
    setEditingGift(g);
    setGiftName(g.name);
    setGiftCategory(g.category);
    setGiftOccasions(g.occasions.length > 0 ? g.occasions : ['Birthday']);
    setGiftAgeGroups(g.ageGroups.length > 0 ? g.ageGroups : ['All Ages']);
    setGiftIsEducational(Boolean(g.isEducationalSpecial));
    setGiftIsStudentRec(Boolean(g.isStudentRecommended));
    setGiftMrp(g.mrp && g.mrp > g.price ? String(g.mrp) : '');
    setGiftPrice(String(g.price));
    setGiftStock(String(g.stockQty));
    setGiftUnit(g.unit);
    setGiftDesc(g.description);
    setGiftHighlightsText((g.highlights ?? []).join('\n'));
    setGiftVariantsText(formatVariantLines(g.variants));
    setGiftFeatured(g.featured);
    setGiftImage(g.image || IMG_GIFT_CELEBRATION);
    setShowGiftModal(true);
  };

  const processGiftImageFile = async (file: File, openNewModal = false) => {
    setUploadingGiftPhoto(true);
    try {
      const cloudUrl = await uploadCatalogueMediaFile(file, 'items', {
        forceFreshUpload: !openNewModal,
        sectionTitle: 'Gift Hampers & Boxes',
        itemTitle: openNewModal ? undefined : giftName.trim() || giftCategory || 'Gift Hamper',
      });
      if (openNewModal) {
        openAddGift(cloudUrl);
        showToast('Gift box photo uploaded to ImageKit Cloud — set Title, MRP & Offer Price to publish!');
      } else {
        setGiftImage(cloudUrl);
        showToast('Gift box photo uploaded to ImageKit Cloud ✓');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloud upload failed — check ImageKit settings');
    } finally {
      setUploadingGiftPhoto(false);
    }
  };

  const handleGiftImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processGiftImageFile(file, false);
  };

  const handleQuickGiftFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processGiftImageFile(file, true);
  };

  const toggleGiftOccasionItem = (occ: GiftOccasion) => {
    setGiftOccasions((prev) =>
      prev.includes(occ) ? (prev.length > 1 ? prev.filter((x) => x !== occ) : prev) : [...prev, occ]
    );
  };

  const toggleGiftAgeItem = (age: GiftAgeGroup) => {
    setGiftAgeGroups((prev) =>
      prev.includes(age) ? (prev.length > 1 ? prev.filter((x) => x !== age) : prev) : [...prev, age]
    );
  };

  const handleSaveGift = (e: React.FormEvent) => {
    e.preventDefault();
    const highlights = giftHighlightsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const variants = parseVariantLines(giftVariantsText);
    const offerPrice = Math.max(49, Number(giftPrice) || 499);
    const rawMrp = Number(giftMrp);
    const validMrp = Number.isFinite(rawMrp) && rawMrp > offerPrice ? Math.round(rawMrp) : 0;
    const payload = {
      name: giftName.trim(),
      category: giftCategory,
      occasions: giftOccasions.length > 0 ? giftOccasions : (['Birthday'] as GiftOccasion[]),
      ageGroups: giftAgeGroups.length > 0 ? giftAgeGroups : (['All Ages'] as GiftAgeGroup[]),
      isEducationalSpecial: giftIsEducational,
      isStudentRecommended: giftIsStudentRec,
      mrp: validMrp,
      price: offerPrice,
      stockQty: Math.max(0, Number(giftStock) || 10),
      unit: giftUnit.trim() || '1 Gift Box',
      description: giftDesc.trim() || 'Thoughtfully curated gift hamper packed fresh for celebrations.',
      highlights: highlights.length > 0 ? highlights : undefined,
      variants: variants.length > 0 ? variants : undefined,
      image: giftImage || IMG_GIFT_CELEBRATION,
      featured: giftFeatured,
      available: editingGift ? editingGift.available : true,
    };
    if (editingGift) {
      updateGiftItem({ ...editingGift, ...payload });
    } else {
      addGiftItem(payload);
    }
    setShowGiftModal(false);
  };

  const openAddEvent = () => {
    setEditingEvent(null);
    setEvtTitle('');
    setEvtSubtitle('');
    setEvtVenue('');
    setEvtGuests('100 Guests');
    setEvtTag('Birthday Celebration');
    setEvtHighlights('6 Gelato Flavours · Branded Balloon Arch');
    setEvtClientName('');
    setEvtFeedback('');
    setEvtRating('5');
    setEvtImage(IMG_EVENT_CART);
    setEvtVideoUrl(undefined);
    setEvtVideoRate(0.65);
    setEvtVideoMeta(undefined);
    setShowEventModal(true);
  };

  const openEditEvent = (evt: OrganizedEvent) => {
    setEditingEvent(evt);
    setEvtTitle(evt.title);
    setEvtSubtitle(evt.subtitle);
    setEvtVenue(evt.venue);
    setEvtGuests(evt.guestCount);
    setEvtTag(evt.categoryTag);
    setEvtHighlights(evt.setupHighlights);
    setEvtClientName(evt.clientName ?? '');
    setEvtFeedback(evt.clientFeedback ?? '');
    setEvtRating(String(evt.rating ?? 5));
    setEvtImage(evt.image);
    setEvtVideoUrl(evt.videoUrl);
    setEvtVideoRate(1.0);
    setEvtVideoMeta(evt.videoMeta);
    setShowEventModal(true);
  };

  const handleEventImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingEventPhoto(true);
    try {
      const cloudUrl = await uploadCatalogueMediaFile(file, 'pages', {
        forceFreshUpload: true,
        sectionTitle: 'Organized Events Gallery',
        itemTitle: evtTitle.trim() || evtTag || 'Event Photo',
      });
      setEvtImage(cloudUrl);
      showToast('Event gallery photo uploaded to ImageKit Cloud ✓');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloud upload failed — check ImageKit settings');
    } finally {
      setUploadingEventPhoto(false);
    }
  };

  const handleEventVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const processed = await validateAndProcessEventVideo(file);
      setEvtVideoUrl(processed.videoUrl);
      setEvtVideoMeta(`${processed.format} · ${processed.sizeMb} MB`);
      showToast(`Event video clip attached (${processed.sizeMb} MB)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid video file');
    }
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: evtTitle.trim(),
      subtitle: evtSubtitle.trim() || 'Styled with One More Scoop signage & branded balloons',
      venue: evtVenue.trim() || 'Renukoot, Sonbhadra',
      guestCount: evtGuests.trim(),
      setupHighlights: evtHighlights.trim(),
      image: evtImage,
      videoUrl: evtVideoUrl,
      videoSlowMoRate: evtVideoUrl ? evtVideoRate : undefined,
      videoMeta: evtVideoUrl ? evtVideoMeta : undefined,
      categoryTag: evtTag,
      clientName: evtClientName.trim() || undefined,
      clientFeedback: evtFeedback.trim() || undefined,
      rating: Number(evtRating) || 5,
    };
    if (editingEvent) {
      updateOrganizedEvent({ ...payload, id: editingEvent.id, published: editingEvent.published });
    } else {
      addOrganizedEvent(payload);
    }
    setShowEventModal(false);
  };

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Segmented Navigation */}
      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low">
          <button
            type="button"
            onClick={() => setTab('master-enquiries')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'master-enquiries'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              inbox
            </span>
            <span>Enquiries Inbox ({masterEnquiries.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('event-projects')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'event-projects'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              celebration
            </span>
            <span>Event &amp; Wedding Projects ({eventProjects.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('inquiries')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'inquiries'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              event_note
            </span>
            <span>Catering Bookings ({bulkInquiries.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('teams')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'teams'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              groups
            </span>
            <span>
              Teams &amp; Date Capacity ({activeTeamsList.length}/{resolvedTeams.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('packages')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'packages'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              redeem
            </span>
            <span>Catering Packages ({bulkPackages.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('pricing')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'pricing'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              payments
            </span>
            <span>Rates &amp; Per-Guest Pricing</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('decor')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'decor'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              celebration
            </span>
            <span>Party Decor Store ({decorItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('gifts')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'gifts'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              card_giftcard
            </span>
            <span>Gift &amp; Educational Store ({giftItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('events')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'events'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              photo_library
            </span>
            <span>Recent Events &amp; Feedback ({organizedEvents.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('e-invites')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'e-invites'
                ? 'bg-[#6B1A30] text-[#F3DFB4] shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              mark_email_read
            </span>
            <span>Interactive E-Invites</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => setActiveModule('food-exhibition')}
            className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded-full border border-light-secondary/40 bg-light-secondary-container/40 text-light-on-secondary-container font-label text-label-md hover:bg-light-secondary hover:text-light-on-secondary transition-colors whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              local_dining
            </span>
            <span>Food Exhibition &amp; Partners</span>
          </button>
          <button
            type="button"
            disabled={exportingPdf}
            onClick={handleExportEventsPdf}
            className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded-full border border-light-primary/40 bg-light-surface-container-low text-light-primary font-label text-label-md hover:bg-light-primary hover:text-light-on-primary transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              picture_as_pdf
            </span>
            <span>{exportingPdf ? 'Exporting A4...' : 'Export Events A4 PDF'}</span>
          </button>
          {tab === 'inquiries' && (
            <button
              type="button"
              onClick={() => setShowInquiryModal(true)}
              className="inline-flex items-center gap-1 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add
              </span>
              <span>Log Catering Booking</span>
            </button>
          )}
          {tab === 'teams' && (
            <button
              type="button"
              onClick={openAddTeam}
              className="inline-flex items-center gap-1 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                group_add
              </span>
              <span>Add Handling Team</span>
            </button>
          )}
          {tab === 'packages' && (
            <button
              type="button"
              onClick={openAddPackage}
              className="inline-flex items-center gap-1 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add
              </span>
              <span>Add Package</span>
            </button>
          )}
          {tab === 'pricing' && (
            <>
              <button
                type="button"
                onClick={resetCateringPricing}
                className="inline-flex items-center gap-1 px-gutter-md py-gutter-sm rounded-full border border-light-outline-variant text-light-on-surface-variant font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  restart_alt
                </span>
                <span>Reset Defaults</span>
              </button>
              <button
                type="button"
                onClick={() => updateCateringPricing(resolveCateringPricingConfig(pricingDraft))}
                className="inline-flex items-center gap-1.5 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer shadow-sm"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  sync
                </span>
                <span>
                  {hasUnsavedPricingChanges ? 'Save & Sync Live to Storefront *' : 'Synced Live'}
                </span>
              </button>
            </>
          )}
          {tab === 'decor' && (
            <button
              type="button"
              onClick={openAddDecor}
              className="inline-flex items-center gap-1 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add
              </span>
              <span>Add Decoration Item</span>
            </button>
          )}
          {tab === 'gifts' && (
            <button
              type="button"
              onClick={() => openAddGift()}
              className="inline-flex items-center gap-1 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add
              </span>
              <span>Add Gift Box</span>
            </button>
          )}
          {tab === 'events' && (
            <button
              type="button"
              onClick={openAddEvent}
              className="inline-flex items-center gap-1 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add
              </span>
              <span>Add Event &amp; Feedback</span>
            </button>
          )}
        </div>
      </div>

      {/* MASTER TAB A: CUSTOMER ENQUIRIES INBOX */}
      {tab === 'master-enquiries' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={enquirySearch}
                onChange={(e) => setEnquirySearch(e.target.value)}
                placeholder="Search enquiry code, client name, phone, venue..."
                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs w-64"
              />
              <select
                value={enquiryStatusFilter}
                onChange={(e) =>
                  setEnquiryStatusFilter(e.target.value as 'ALL' | CustomerEnquiryStatus)
                }
                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="New">New</option>
                <option value="Under Review">Under Review</option>
                <option value="Quoted">Quoted</option>
                <option value="Converted to Project">Converted to Project</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const n = await syncPublicInboxToEnquiries();
                  showToast(
                    n > 0
                      ? `Synced ${n} public storefront enquiries.`
                      : 'Public enquiry inbox is up to date.'
                  );
                }}
                className="px-3.5 py-1.5 rounded-full border border-stone-300 text-xs font-semibold hover:bg-stone-50 cursor-pointer"
              >
                Sync Public Leads
              </button>
              <button
                type="button"
                onClick={() => setShowNewMasterEnquiryForm((p) => !p)}
                className="px-4 py-1.5 rounded-full bg-[#411902] text-white text-xs font-bold cursor-pointer"
              >
                + Log Direct Enquiry
              </button>
            </div>
          </div>

          {showNewMasterEnquiryForm && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const nowIso = new Date().toISOString();
                const enq: CustomerEnquiryDoc = {
                  id: `enq_${Date.now().toString(36)}`,
                  enquiryCode: `ENQ-${Math.floor(1000 + Math.random() * 9000)}`,
                  source: 'admin_walkin',
                  customerUid: firebaseUser?.uid || 'walkin_client',
                  customerName: newEnqForm.customerName.trim(),
                  customerPhone: newEnqForm.customerPhone.trim(),
                  ...(newEnqForm.customerEmail.trim()
                    ? { customerEmail: newEnqForm.customerEmail.trim() }
                    : {}),
                  eventTitle:
                    newEnqForm.eventTitle.trim() ||
                    `${newEnqForm.customerName.trim()} — ${newEnqForm.eventType}`,
                  eventType: newEnqForm.eventType,
                  eventStartDate: newEnqForm.eventStartDate,
                  venueText: newEnqForm.venueText.trim() || 'Renukoot Venue TBD',
                  estimatedGuestCount: Math.max(1, newEnqForm.estimatedGuestCount),
                  items: [],
                  estimatedTotalInr: Math.max(0, newEnqForm.estimatedTotalInr),
                  notes: newEnqForm.notes.trim(),
                  status: 'New',
                  createdAtIso: nowIso,
                  updatedAtIso: nowIso,
                };
                await saveCustomerEnquiry(enq);
                setShowNewMasterEnquiryForm(false);
                showToast(`Logged enquiry ${enq.enquiryCode}`);
              }}
              className="bg-white rounded-xl border border-stone-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input
                type="text"
                required
                value={newEnqForm.customerName}
                onChange={(e) =>
                  setNewEnqForm({ ...newEnqForm, customerName: e.target.value })
                }
                placeholder="Client Name *"
                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
              />
              <input
                type="tel"
                required
                value={newEnqForm.customerPhone}
                onChange={(e) =>
                  setNewEnqForm({ ...newEnqForm, customerPhone: e.target.value })
                }
                placeholder="Client Phone *"
                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
              />
              <input
                type="text"
                value={newEnqForm.eventTitle}
                onChange={(e) =>
                  setNewEnqForm({ ...newEnqForm, eventTitle: e.target.value })
                }
                placeholder="Event Title (e.g. Sharma Wedding)"
                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
              />
              <select
                value={newEnqForm.eventType}
                onChange={(e) =>
                  setNewEnqForm({ ...newEnqForm, eventType: e.target.value })
                }
                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
              >
                <option value="Wedding">Wedding / Shaadi</option>
                <option value="Engagement">Engagement / Roka</option>
                <option value="Birthday">Birthday Party</option>
                <option value="Corporate">Corporate Event</option>
              </select>
              <input
                type="date"
                value={newEnqForm.eventStartDate}
                onChange={(e) =>
                  setNewEnqForm({ ...newEnqForm, eventStartDate: e.target.value })
                }
                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
              />
              <input
                type="text"
                value={newEnqForm.venueText}
                onChange={(e) =>
                  setNewEnqForm({ ...newEnqForm, venueText: e.target.value })
                }
                placeholder="Venue / Area"
                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
              />
              <input
                type="number"
                value={newEnqForm.estimatedGuestCount}
                onChange={(e) =>
                  setNewEnqForm({
                    ...newEnqForm,
                    estimatedGuestCount: Number(e.target.value) || 100,
                  })
                }
                placeholder="Guest Count"
                className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
              >
                Save Enquiry
              </button>
            </form>
          )}

          {(() => {
            const q = enquirySearch.trim().toLowerCase();
            const list = masterEnquiries.filter((e) => {
              if (enquiryStatusFilter !== 'ALL' && e.status !== enquiryStatusFilter) return false;
              if (!q) return true;
              return `${e.enquiryCode} ${e.customerName} ${e.customerPhone} ${e.eventTitle} ${e.venueText}`
                .toLowerCase()
                .includes(q);
            });
            if (list.length === 0) {
              return (
                <div className="bg-white rounded-xl border border-dashed border-stone-300 p-10 text-center text-xs text-stone-500">
                  No master enquiries match the current filter. Storefront Event Plan Basket submissions and direct admin leads appear here.
                </div>
              );
            }
            return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {list.map((enq) => (
                  <div
                    key={enq.id}
                    className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-[#A5374F]">
                          {enq.enquiryCode} • {enq.source === 'storefront_basket' ? 'Storefront Basket' : 'Admin Desk'}
                        </span>
                        <h3 className="font-bold text-base text-[#411902]">
                          {enq.eventTitle}
                        </h3>
                        <p className="text-xs text-stone-600">
                          {enq.customerName} · {enq.customerPhone} · Date: {enq.eventStartDate} ·{' '}
                          {enq.estimatedGuestCount} Guests
                        </p>
                        <p className="text-[11px] text-stone-500">Venue: {enq.venueText}</p>
                      </div>
                      <div className="text-right">
                        <span className="font-mono text-sm font-bold text-[#411902] block">
                          Est. ₹{enq.estimatedTotalInr.toLocaleString('en-IN')}
                        </span>
                        <select
                          value={enq.status}
                          onChange={(e) =>
                            void updateEnquiryStatus(
                              enq.id,
                              e.target.value as CustomerEnquiryStatus
                            )
                          }
                          className="mt-1 px-2 py-1 rounded border border-stone-300 text-[11px] bg-white font-semibold"
                        >
                          <option value="New">New</option>
                          <option value="Under Review">Under Review</option>
                          <option value="Quoted">Quoted</option>
                          <option value="Converted to Project">Converted to Project</option>
                          <option value="Archived">Archived</option>
                        </select>
                      </div>
                    </div>

                    {enq.items.length > 0 && (
                      <div className="rounded-xl bg-[#FAF6F0] p-2.5 space-y-1">
                        <span className="text-[10px] font-bold uppercase text-stone-500 block">
                          Shortlisted Services ({enq.items.length})
                        </span>
                        {enq.items.map((it, idx) => (
                          <div key={idx} className="flex justify-between text-[11px] text-stone-700">
                            <span className="truncate pr-2">
                              {it.qty}× {it.titleSnapshot}{' '}
                              {it.functionPreference ? `(${it.functionPreference})` : ''}
                            </span>
                            <span className="font-mono shrink-0">
                              ₹{(it.unitPriceSnapshot * it.qty).toLocaleString('en-IN')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                      <span className="text-[11px] text-stone-500 truncate max-w-xs">
                        {enq.notes || 'No custom brief note'}
                      </span>
                      {enq.linkedEventProjectId ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProjectId(enq.linkedEventProjectId!);
                            setTab('event-projects');
                          }}
                          className="px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold cursor-pointer"
                        >
                          Open Event Project →
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            const proj = await convertEnquiryToEventProject(enq);
                            setSelectedProjectId(proj.id);
                            setTab('event-projects');
                            showToast(
                              `Converted ${enq.enquiryCode} into Event Project ${proj.projectCode}!`
                            );
                          }}
                          className="px-4 py-1.5 rounded-full bg-[#411902] hover:bg-[#5A2405] text-white text-xs font-bold cursor-pointer"
                        >
                          Convert to Event Project →
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {/* MASTER TAB B: EVENT & WEDDING PROJECTS WORKSPACE */}
      {tab === 'event-projects' && (
        <div className="space-y-4">
          {(() => {
            const activeProj = eventProjects.find((p) => p.id === selectedProjectId) || null;
            if (activeProj) {
              return (
                <EventFunctionsManager
                  project={activeProj}
                  allProjects={eventProjects}
                  onBackToProjects={() => setSelectedProjectId('')}
                  onOpenQuotations={() => setActiveModule('quotations-payments')}
                />
              );
            }

            return (
              <>
                <div className="bg-white rounded-xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-sm text-[#411902]">
                      Multi-Function Wedding &amp; Event Projects
                    </h3>
                    <p className="text-xs text-stone-500">
                      Manage Haldi, Mehendi, Sangeet, Wedding &amp; Reception ceremonies, assign vendors with date conflict checks, checklists, and guests.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={refreshingProjects}
                      onClick={async () => {
                        setRefreshingProjects(true);
                        try {
                          await refreshEventProjects(true);
                          showToast('Event projects refreshed from cloud.');
                        } finally {
                          setRefreshingProjects(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-stone-300 bg-white hover:bg-stone-50 text-[#411902] text-xs font-semibold cursor-pointer disabled:opacity-50"
                      title="Refresh Event Projects from Firestore"
                    >
                      <span
                        className={`material-symbols-outlined text-[16px] ${refreshingProjects ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      >
                        refresh
                      </span>
                      {refreshingProjects ? 'Refreshing...' : 'Refresh'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewProjectForm((p) => !p)}
                      className="px-4 py-2 rounded-full bg-[#411902] text-white text-xs font-bold cursor-pointer"
                    >
                      + Create Event Project
                    </button>
                  </div>
                </div>

                {showNewProjectForm && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const uid = firebaseUser?.uid || 'local_admin';
                      const nowIso = new Date().toISOString();
                      const proj: EventProjectDoc = {
                        id: `proj_${Date.now().toString(36)}`,
                        projectCode: `EVT-${Math.floor(1000 + Math.random() * 9000)}`,
                        title: newProjForm.title.trim(),
                        eventType: newProjForm.eventType,
                        clientUid: uid,
                        clientName: newProjForm.clientName.trim(),
                        clientPhone: newProjForm.clientPhone.trim(),
                        ...(newProjForm.clientEmail.trim()
                          ? { clientEmail: newProjForm.clientEmail.trim() }
                          : {}),
                        startDate: newProjForm.startDate,
                        endDate: newProjForm.startDate,
                        primaryVenueName: newProjForm.primaryVenueName.trim() || 'Venue TBD',
                        totalEstimatedGuests: Math.max(1, newProjForm.totalEstimatedGuests),
                        targetBudgetInr: Math.max(0, newProjForm.targetBudgetInr),
                        coordinatorUid: uid,
                        coordinatorName: userProfile?.displayName || 'Event Desk',
                        status: 'Planning',
                        createdByUid: uid,
                        updatedByUid: uid,
                        createdAtIso: nowIso,
                        updatedAtIso: nowIso,
                      };
                      await saveEventProject(proj);
                      setShowNewProjectForm(false);
                      setSelectedProjectId(proj.id);
                      showToast(`Created Event Project ${proj.projectCode}`);
                    }}
                    className="bg-white rounded-xl border border-stone-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3"
                  >
                    <input
                      type="text"
                      required
                      value={newProjForm.title}
                      onChange={(e) =>
                        setNewProjForm({ ...newProjForm, title: e.target.value })
                      }
                      placeholder="Event Project Title *"
                      className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={newProjForm.clientName}
                      onChange={(e) =>
                        setNewProjForm({ ...newProjForm, clientName: e.target.value })
                      }
                      placeholder="Client Name *"
                      className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                    />
                    <input
                      type="tel"
                      required
                      value={newProjForm.clientPhone}
                      onChange={(e) =>
                        setNewProjForm({ ...newProjForm, clientPhone: e.target.value })
                      }
                      placeholder="Client Phone *"
                      className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                    />
                    <select
                      value={newProjForm.eventType}
                      onChange={(e) =>
                        setNewProjForm({ ...newProjForm, eventType: e.target.value })
                      }
                      className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                    >
                      <option value="Wedding">Wedding / Shaadi</option>
                      <option value="Birthday">Birthday Party</option>
                      <option value="Corporate">Corporate Event</option>
                      <option value="Engagement">Engagement</option>
                    </select>
                    <input
                      type="date"
                      value={newProjForm.startDate}
                      onChange={(e) =>
                        setNewProjForm({ ...newProjForm, startDate: e.target.value })
                      }
                      className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={newProjForm.primaryVenueName}
                      onChange={(e) =>
                        setNewProjForm({ ...newProjForm, primaryVenueName: e.target.value })
                      }
                      placeholder="Primary Venue / Lawn"
                      className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                    />
                    <input
                      type="number"
                      value={newProjForm.targetBudgetInr}
                      onChange={(e) =>
                        setNewProjForm({
                          ...newProjForm,
                          targetBudgetInr: Number(e.target.value) || 0,
                        })
                      }
                      placeholder="Target Budget ₹"
                      className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
                    />
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
                    >
                      Create &amp; Open Functions
                    </button>
                  </form>
                )}

                {eventProjects.length === 0 ? (
                  <div className="bg-white rounded-xl border border-dashed border-stone-300 p-10 text-center text-xs text-stone-500">
                    No Event Projects yet. Convert an inquiry from Enquiries Inbox or create a new wedding/corporate project above.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {eventProjects.map((proj) => (
                      <div
                        key={proj.id}
                        className="bg-white rounded-2xl border border-stone-200 hover:border-[#411902] p-4 flex flex-col justify-between gap-3 transition"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-[#A5374F]">
                              {proj.projectCode} • {proj.eventType}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[#FAF6F0] text-[10px] font-bold text-[#411902]">
                              {proj.status}
                            </span>
                          </div>
                          <h4 className="font-bold text-base text-[#411902] mt-1">
                            {proj.title}
                          </h4>
                          <p className="text-xs text-stone-600 mt-1">
                            {proj.clientName} · {proj.clientPhone}
                          </p>
                          <p className="text-[11px] text-stone-500 mt-0.5">
                            {proj.startDate} • {proj.primaryVenueName} • {proj.totalEstimatedGuests} Pax
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-stone-100">
                          <span className="font-mono text-xs font-bold text-stone-700">
                            Budget: ₹{proj.targetBudgetInr.toLocaleString('en-IN')}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedProjectId(proj.id)}
                            className="px-3.5 py-1.5 rounded-full bg-[#411902] text-white text-xs font-bold cursor-pointer"
                          >
                            Manage Functions →
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      )}

      {/* TAB 1: CATERING & BULK INQUIRIES INBOX */}
      {tab === 'inquiries' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
          {bulkInquiries.map((inq) => {
            const nextStatus = NEXT_STATUS[inq.status];
            const perGuest =
              inq.effectivePerGuest ??
              (inq.guestCountNumber && inq.guestCountNumber > 0
                ? Math.round(inq.estimatedQuote / inq.guestCountNumber)
                : null);
            const advPct = inq.advancePercent ?? cateringPricing.advancePercent;
            const advAmt =
              inq.advanceAmount && inq.advanceAmount > 0
                ? inq.advanceAmount
                : Math.round((inq.estimatedQuote * advPct) / 100);
            const isEditingQuote = editingQuoteId === inq.id;
            const dateAvail = evaluateDateTeamAvailability(
              inq.eventDate,
              resolvedTeams,
              bulkInquiries,
              inq.guestCountNumber
            );
            const sameDatePeers = dateAvail.dateBookings.filter((b) => b.id !== inq.id);
            const allocatedSlot = dateAvail.engagedTeams.find(
              (slot) => slot.booking.id === inq.id
            );
            const assignedTeamObj =
              resolvedTeams.find((t) => t.id === inq.assignedTeamId) || allocatedSlot?.team;

            return (
              <article
                key={inq.id}
                className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                          {getOccasionIcon(inq.eventType)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="font-mono text-label-sm text-light-secondary flex flex-wrap items-baseline gap-x-1">
                          <span>{inq.id} · {inq.eventType} ·</span>
                          <OrderDateTimeBadge value={inq.createdAt} recordId={inq.id} />
                        </span>
                        <h3 className="font-title text-title-lg text-light-on-surface mt-0.5 truncate">
                          {inq.contactName}
                        </h3>
                      </div>
                    </div>
                    <span
                      className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm shrink-0 ${
                        inq.status === 'New Inquiry'
                          ? 'bg-warning-container text-on-warning-container'
                          : inq.status === 'Quoted'
                            ? 'bg-info-container text-on-info-container'
                            : 'bg-success-container text-on-success-container'
                      }`}
                    >
                      {inq.status}
                    </span>
                  </div>

                  <p className="font-body text-body-sm text-light-on-surface-variant mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">
                        location_on
                      </span>
                      <span>
                        {inq.venue}
                        {inq.venueType ? ` (${inq.venueType})` : ''}
                      </span>
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-body-md text-light-secondary" aria-hidden="true">
                        calendar_month
                      </span>
                      <span>
                        {inq.eventDate}
                        {inq.eventTime ? ` ${inq.eventTime}` : ''}
                      </span>
                    </span>
                    <span>·</span>
                    <span>
                      {inq.guestCountNumber ? `${inq.guestCountNumber} Guests · ` : ''}
                      {inq.guestTier} · {inq.contactPhone}
                    </span>
                  </p>

                  {sameDatePeers.length > 0 && inq.status !== 'Completed' && (
                    <div
                      className={`mb-3 px-3 py-2 rounded-md border flex flex-wrap items-center justify-between gap-2 text-xs ${
                        dateAvail.isOverCapacity
                          ? 'bg-light-error-container/50 border-light-error/40 text-light-error'
                          : 'bg-warning-container/60 border-warning/40 text-on-warning-container'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 font-label font-semibold">
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          warning
                        </span>
                        <span>
                          Same-Date Event Notice ({inq.eventDate}): {dateAvail.bookedCount} Bookings
                          · {dateAvail.engagedTeams.length}/{dateAvail.activeTeamsCount} Teams Engaged
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setTab('teams')}
                        className="font-label underline hover:opacity-80 cursor-pointer"
                      >
                        Manage Date Teams
                      </button>
                    </div>
                  )}

                  {/* Catering Handling Team Assignment Selector */}
                  <div className="mb-3 px-3 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant/50 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="material-symbols-outlined text-body-lg text-light-primary shrink-0"
                        aria-hidden="true"
                      >
                        {assignedTeamObj ? getTeamMaterialIcon(assignedTeamObj.icon) : 'groups'}
                      </span>
                      <div className="min-w-0">
                        <span className="block font-label text-[11px] text-light-on-surface-variant">
                          Handling Team &amp; Strength
                        </span>
                        <span className="block font-label text-xs text-light-on-surface font-semibold truncate tabular-nums">
                          {assignedTeamObj
                            ? `${assignedTeamObj.name} · ${assignedTeamObj.strengthCount} Specialists (Up to ${assignedTeamObj.maxGuestCapacity}g)`
                            : 'No Team Assigned — Assign Below'}
                        </span>
                      </div>
                    </div>
                    <select
                      aria-label={`Assign handling team for ${inq.contactName}`}
                      value={inq.assignedTeamId || assignedTeamObj?.id || ''}
                      onChange={(e) => assignTeamToBulkInquiry(inq.id, e.target.value)}
                      className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-label text-xs text-light-on-surface cursor-pointer"
                    >
                      <option value="">Auto / Unassigned</option>
                      {resolvedTeams.map((team) => {
                        const takenElsewhere = dateAvail.engagedTeams.some(
                          (slot) => slot.team.id === team.id && slot.booking.id !== inq.id
                        );
                        return (
                          <option key={team.id} value={team.id}>
                            {team.name} ({team.strengthCount} Crew)
                            {takenElsewhere ? ' — Busy on Date' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="rounded-md bg-light-surface-container-low p-gutter-md mb-3 flex flex-col gap-1.5">
                    {inq.appliedPackageTitle && (
                      <p className="font-label text-label-sm text-light-primary">
                        Package Ref: {inq.appliedPackageTitle}
                      </p>
                    )}
                    {inq.religionTradition && (
                      <p className="font-label text-label-sm text-light-primary">
                        Tradition: {inq.religionTradition}
                        {inq.customTraditionNote ? ` (${inq.customTraditionNote})` : ''}
                      </p>
                    )}
                    <p className="font-label text-label-sm text-light-on-surface">
                      Counters: {(inq.liveCounters && inq.liveCounters.length > 0 ? inq.liveCounters : inq.menuMix).join(', ')}
                    </p>
                    {inq.selectedFoodMenu && inq.selectedFoodMenu.length > 0 && (
                      <p className="font-body text-body-sm text-light-on-surface">
                        Bhojan Food Menu ({inq.selectedFoodMenu.length}):{' '}
                        {inq.selectedFoodMenu.join(', ')}
                      </p>
                    )}
                    {inq.selectedDishes && inq.selectedDishes.length > 0 && (
                      <p className="font-body text-body-sm text-light-on-surface">
                        Kitchen Dishes: {inq.selectedDishes.join(', ')}
                      </p>
                    )}
                    {inq.decorAddons && inq.decorAddons.length > 0 && (
                      <p className="font-body text-body-sm text-light-secondary">
                        Decor Add-ons: {inq.decorAddons.join(', ')}
                      </p>
                    )}
                    {inq.selectedInfraItems && inq.selectedInfraItems.length > 0 && (
                      <p className="font-body text-body-sm text-light-primary">
                        Gate-to-Stage Setup ({inq.selectedInfraItems.length}):{' '}
                        {inq.selectedInfraItems
                          .map((it) => `${it.name} (₹${it.price.toLocaleString('en-IN')})`)
                          .join(' · ')}
                      </p>
                    )}
                    {inq.dietaryPrefs && inq.dietaryPrefs.length > 0 && (
                      <p className="font-body text-body-sm text-success">
                        Dietary: {inq.dietaryPrefs.join(' · ')}
                      </p>
                    )}
                    {(inq.servingStyle || inq.staffRequired || inq.dryIceBackup) && (
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {inq.servingStyle ?? 'Live Service'}
                        {inq.staffRequired ? ' · Uniformed Staff Included' : ''}
                        {inq.dryIceBackup ? ' · Dry-Ice Backup' : ''}
                      </p>
                    )}

                    {(inq.plateSubtotal !== undefined ||
                      inq.countersCost !== undefined ||
                      inq.infraCost !== undefined ||
                      inq.foodMenuExtraCost !== undefined ||
                      inq.specialistsFeeCost !== undefined ||
                      inq.discountSavings !== undefined) && (
                      <div className="pt-1.5 mt-1 border-t border-light-outline-variant/40 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                        {inq.plateSubtotal !== undefined && (
                          <span>
                            Menu: ₹{inq.plateSubtotal.toLocaleString('en-IN')}
                            {inq.perGuestBaseRate ? ` (₹${inq.perGuestBaseRate}/g)` : ''}
                          </span>
                        )}
                        {inq.foodMenuExtraCost !== undefined && inq.foodMenuExtraCost > 0 && (
                          <span>
                            Bhojan Upgrade: ₹{inq.foodMenuExtraCost.toLocaleString('en-IN')}
                          </span>
                        )}
                        {inq.countersCost !== undefined && inq.countersCost > 0 && (
                          <span>Counters: ₹{inq.countersCost.toLocaleString('en-IN')}</span>
                        )}
                        {inq.decorCost !== undefined && inq.decorCost > 0 && (
                          <span>Decor: ₹{inq.decorCost.toLocaleString('en-IN')}</span>
                        )}
                        {inq.infraCost !== undefined && inq.infraCost > 0 && (
                          <span>Gate-to-Stage: ₹{inq.infraCost.toLocaleString('en-IN')}</span>
                        )}
                        {inq.staffCost !== undefined && inq.staffCost > 0 && (
                          <span>Staff: ₹{inq.staffCost.toLocaleString('en-IN')}</span>
                        )}
                        {inq.dryIceCost !== undefined && inq.dryIceCost > 0 && (
                          <span>Dry-Ice: ₹{inq.dryIceCost.toLocaleString('en-IN')}</span>
                        )}
                        {inq.specialistsFeeCost !== undefined && inq.specialistsFeeCost > 0 && (
                          <span>
                            Specialists: ₹{inq.specialistsFeeCost.toLocaleString('en-IN')}
                          </span>
                        )}
                        {inq.discountSavings !== undefined && inq.discountSavings > 0 && (
                          <span className="text-success font-semibold">
                            Discount ({inq.discountPct ?? 0}%): −₹
                            {inq.discountSavings.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    )}

                    {(inq.advancePaymentMode || inq.policyAccepted) && (
                      <p className="font-label text-[11px] text-success pt-0.5">
                        {inq.advancePaymentMode ? `Lock Mode: ${inq.advancePaymentMode}` : 'Advance Locked'}
                        {inq.policyAccepted ? ' · Damage Liability & Policy Accepted ✓' : ''}
                      </p>
                    )}

                    {(inq.selectedPartnerBrand ||
                      inq.selectedMasterChef ||
                      inq.selectedEventOrganiser) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {inq.selectedPartnerBrand && (
                          <span className="px-2.5 py-0.5 rounded-full bg-light-primary/10 text-light-primary font-label text-[11px]">
                            Brand: {inq.selectedPartnerBrand}
                          </span>
                        )}
                        {inq.selectedMasterChef && (
                          <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-[11px]">
                            Chef: {inq.selectedMasterChef}
                          </span>
                        )}
                        {inq.selectedEventOrganiser && (
                          <span className="px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-[11px]">
                            Organiser: {inq.selectedEventOrganiser}
                          </span>
                        )}
                      </div>
                    )}
                    <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                      {inq.notes}
                    </p>
                  </div>
                </div>

                <div className="pt-gutter-md border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-gutter-md">
                  <div>
                    <span className="font-label text-label-sm text-light-on-surface-variant block">
                      Estimated Quote
                      {perGuest ? ` · ₹${perGuest.toLocaleString('en-IN')}/guest all-in` : ''}
                      {` · ${advPct}% Adv: ₹${advAmt.toLocaleString('en-IN')}`}
                    </span>
                    {isEditingQuote ? (
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="font-mono text-title-md text-light-primary">₹</span>
                        <input
                          type="number"
                          min={500}
                          value={quoteDraft}
                          onChange={(e) => setQuoteDraft(e.target.value)}
                          className="w-28 px-2 py-1 rounded-md border border-light-primary bg-light-surface-bright font-mono text-title-md tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const updatedVal = Math.max(500, Math.round(Number(quoteDraft) || inq.estimatedQuote));
                            updateBulkInquiryStatus(inq.id, inq.status, updatedVal);
                            setEditingQuoteId(null);
                          }}
                          className="px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-xs cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingQuoteId(null)}
                          className="px-2 py-1 rounded-full text-light-on-surface-variant font-label text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-2">
                        <span className="font-display text-headline-md text-light-primary tabular-nums">
                          ₹{inq.estimatedQuote.toLocaleString('en-IN')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingQuoteId(inq.id);
                            setQuoteDraft(String(inq.estimatedQuote));
                          }}
                          className="font-label text-xs text-light-secondary hover:underline cursor-pointer"
                        >
                          Edit Quote
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void downloadCateringEstimatePdf(
                          inq,
                          settings,
                          cateringPricing.foodMenu,
                          {
                            isDraftPreview: false,
                            customCategories: cateringPricing.customFoodCategories,
                          }
                        ).then((file) => {
                          showToast(`Booking PDF saved: ${file}`);
                        });
                      }}
                      className="px-3 py-1.5 rounded-full border border-light-outline-variant bg-light-surface-bright hover:bg-light-surface-container-low text-light-on-surface font-label text-label-sm cursor-pointer inline-flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        description
                      </span>
                      <span>Estimate PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void downloadCateringMaterialPrepPdf(
                          inq,
                          settings,
                          cateringPricing.foodMenu
                        ).then((file) => {
                          showToast(`Material Prep PDF saved: ${file}`);
                        });
                      }}
                      className="px-3 py-1.5 rounded-full border border-light-primary/40 bg-light-primary/10 hover:bg-light-primary/20 text-light-primary font-label text-label-sm cursor-pointer inline-flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        inventory_2
                      </span>
                      <span>Material Prep PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteBulkInquiry(inq.id)}
                      className="px-3 py-1.5 rounded-full text-light-error hover:bg-light-error-container/40 font-label text-label-sm cursor-pointer"
                    >
                      Delete
                    </button>
                    {nextStatus && (
                      <button
                        type="button"
                        onClick={() => updateBulkInquiryStatus(inq.id, nextStatus)}
                        className="px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
                      >
                        Mark {nextStatus}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* TAB 1B: HANDLING TEAMS, SAME-DATE COLLISION GUARD & AUTO-PAUSE */}
      {tab === 'teams' && (
        <div className="flex flex-col gap-gutter-xl">
          {/* 3-Column Executive Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
            <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex items-start gap-3">
              <div className="w-11 h-11 rounded-md bg-light-primary/10 text-light-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  groups
                </span>
              </div>
              <div className="min-w-0">
                <p className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                  Active Teams &amp; Crew Strength
                </p>
                <h3 className="font-display text-headline-sm text-light-on-surface mt-0.5 tabular-nums">
                  {activeTeamsList.length} of {resolvedTeams.length} Active Teams
                </h3>
                <p className="font-mono text-xs text-light-primary mt-1 tabular-nums">
                  {totalCrewStrength} Total Handling Specialists Ready
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex items-start gap-3">
              <div
                className={`w-11 h-11 rounded-md flex items-center justify-center shrink-0 ${
                  fullOrConflictDatesCount > 0
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-success-container text-on-success-container'
                }`}
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  event_busy
                </span>
              </div>
              <div className="min-w-0">
                <p className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                  Same-Date Schedule &amp; Lockouts
                </p>
                <h3 className="font-display text-headline-sm text-light-on-surface mt-0.5 tabular-nums">
                  {upcomingDateGroups.length} Upcoming Event Dates
                </h3>
                <p className="font-body text-xs text-light-on-surface-variant mt-1 tabular-nums">
                  {fullOrConflictDatesCount === 0
                    ? 'Zero date conflicts — all dates have vacant teams'
                    : `${fullOrConflictDatesCount} date(s) at 100% team capacity — auto-paused online`}
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-md flex items-center justify-center shrink-0 ${
                      cateringServiceControl?.status === 'inactive'
                        ? 'bg-light-error-container text-light-error'
                        : 'bg-success-container text-on-success-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      {cateringServiceControl?.status === 'inactive'
                        ? 'pause_circle'
                        : 'verified'}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                      Storefront Catering Gate
                    </p>
                    <h3 className="font-title text-title-md text-light-on-surface mt-0.5">
                      {cateringServiceControl?.status === 'inactive'
                        ? 'Paused Manually'
                        : 'Live & Accepting Slots'}
                    </h3>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleGlobalCateringPause}
                  className={`px-3 py-1.5 rounded-full font-label text-xs cursor-pointer ${
                    cateringServiceControl?.status === 'inactive'
                      ? 'bg-success text-white'
                      : 'bg-light-error-container text-light-error hover:bg-light-error hover:text-white'
                  }`}
                >
                  {cateringServiceControl?.status === 'inactive'
                    ? 'Resume Catering Online'
                    : 'Pause All Catering'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModule('services')}
                  className="px-3 py-1.5 rounded-full border border-light-outline-variant font-label text-xs text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                >
                  Services Control
                </button>
              </div>
            </div>
          </div>

          {/* Auto-Pause Circulation Policy Card */}
          <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    shield_lock
                  </span>
                </div>
                <div>
                  <h2 className="font-title text-title-lg text-light-on-surface">
                    Auto-Pause Circulation &amp; Overbooking Guard
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                    When every active handling team is engaged on a chosen date (or marked stand-by), One More Scoop automatically circulates your pause notice on the customer Catering Studio and blocks new bookings for that date.
                  </p>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant/60 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={pricingDraft.autoPauseWhenTeamsFull}
                  onChange={(e) => {
                    const next = {
                      ...pricingDraft,
                      autoPauseWhenTeamsFull: e.target.checked,
                    };
                    setPricingDraft(next);
                    updateCateringPricing(resolveCateringPricingConfig(next));
                  }}
                  className="w-4 h-4 accent-light-primary"
                />
                <span className="font-label text-xs font-semibold text-light-on-surface">
                  Auto-Pause When All Teams Engaged
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <div>
                <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                  Auto-Pause Notice Shown to Customers (One Line)
                </label>
                <input
                  type="text"
                  value={pricingDraft.teamsFullPauseMessage}
                  onChange={(e) =>
                    setPricingDraft((prev) => ({
                      ...prev,
                      teamsFullPauseMessage: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                  Fallback Next-Availability Hint (when no date slot open)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={pricingDraft.teamsFullResumeHint}
                    onChange={(e) =>
                      setPricingDraft((prev) => ({
                        ...prev,
                        teamsFullResumeHint: e.target.value,
                      }))
                    }
                    className="flex-1 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => updateCateringPricing(resolveCateringPricingConfig(pricingDraft))}
                    className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs cursor-pointer shrink-0"
                  >
                    Save Guard Copy
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Same-Date Event Collision & Dispatch Timeline */}
          <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="material-symbols-outlined text-title-lg text-light-primary"
                  aria-hidden="true"
                >
                  calendar_view_day
                </span>
                <div>
                  <h2 className="font-title text-title-lg text-light-on-surface">
                    Same-Date Dispatch Board &amp; Crew Allocation
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Review all events sharing a calendar date to prevent double-booking any handling crew.
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
                {upcomingDateGroups.length} Active Dates Scheduled
              </span>
            </div>

            {upcomingDateGroups.length === 0 ? (
              <div className="rounded-md bg-light-surface-container-low p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                No active upcoming bookings yet — every active catering team is vacant across all upcoming dates.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {upcomingDateGroups.map(({ dateIso, availability, totalGuests }) => {
                  const capacityPct =
                    availability.activeTeamsCount > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (availability.bookedCount / availability.activeTeamsCount) * 100
                          )
                        )
                      : 100;
                  const nextOpen = findNextAvailableCateringDate(
                    dateIso,
                    resolvedTeams,
                    bulkInquiries
                  );

                  return (
                    <div
                      key={dateIso}
                      className={`rounded-md p-gutter-md border flex flex-col gap-3 ${
                        availability.isOverCapacity
                          ? 'bg-light-error-container/25 border-light-error/50'
                          : availability.isDateFull
                            ? 'bg-warning-container/35 border-warning/45'
                            : 'bg-light-surface-container-low border-light-outline-variant/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono text-title-sm font-bold text-light-on-surface tabular-nums">
                            {dateIso}
                          </span>
                          <span className="font-label text-xs text-light-on-surface-variant tabular-nums">
                            {availability.bookedCount}/{availability.activeTeamsCount} Teams Engaged ·{' '}
                            {totalGuests.toLocaleString('en-IN')} Total Guests ·{' '}
                            {availability.freeCrewStrength} Crew Vacant
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-label text-xs font-semibold ${
                              availability.isOverCapacity
                                ? 'text-light-error'
                                : availability.isDateFull
                                  ? 'text-on-warning-container'
                                  : 'text-success'
                            }`}
                          >
                            {availability.isOverCapacity
                              ? 'Over-Capacity Alert — Rebalance Date'
                              : availability.isDateFull
                                ? '100% Booked · Auto-Paused on Storefront'
                                : `${availability.availableTeams.length} Team Slot(s) Open`}
                          </span>
                          {availability.isDateFull && nextOpen && (
                            <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                              · Next Open: {nextOpen}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-light-surface-variant overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            availability.isOverCapacity
                              ? 'bg-light-error'
                              : availability.isDateFull
                                ? 'bg-warning'
                                : 'bg-light-primary'
                          }`}
                          style={{ width: `${capacityPct}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {availability.dateBookings.map((booking) => {
                          const slot = availability.engagedTeams.find(
                            (s) => s.booking.id === booking.id
                          );
                          const effectiveTeam =
                            resolvedTeams.find((t) => t.id === booking.assignedTeamId) ||
                            slot?.team;

                          return (
                            <div
                              key={booking.id}
                              className="p-2.5 rounded bg-light-surface-container-lowest border border-light-outline-variant/50 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="font-label text-xs font-semibold text-light-on-surface truncate">
                                  {booking.contactName} · {booking.eventType}
                                </p>
                                <p className="font-body text-[11px] text-light-on-surface-variant truncate tabular-nums">
                                  {booking.venue} · {booking.guestCountNumber ?? '—'} Guests ·{' '}
                                  {booking.status}
                                </p>
                              </div>
                              <select
                                aria-label={`Dispatch team for ${booking.contactName} on ${dateIso}`}
                                value={booking.assignedTeamId || effectiveTeam?.id || ''}
                                onChange={(e) =>
                                  assignTeamToBulkInquiry(booking.id, e.target.value)
                                }
                                className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-label text-[11px] text-light-on-surface shrink-0 cursor-pointer"
                              >
                                <option value="">Unassigned</option>
                                {resolvedTeams.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.name} ({t.strengthCount})
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Catering Handling Teams Roster */}
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-title text-title-lg text-light-on-surface">
                  One More Scoop Catering Handling Teams
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Every active team name &amp; crew strength here is showcased live on the customer Catering Studio before booking.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddTeam}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  add
                </span>
                <span>New Handling Team</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg items-stretch">
              {resolvedTeams.map((team) => {
                const assignedUpcoming = bulkInquiries.filter(
                  (inq) =>
                    inq.status !== 'Completed' &&
                    (inq.assignedTeamId === team.id ||
                      upcomingDateGroups.some((g) =>
                        g.availability.engagedTeams.some(
                          (slot) => slot.team.id === team.id && slot.booking.id === inq.id
                        )
                      ))
                );

                return (
                  <article
                    key={team.id}
                    className={`rounded-lg p-gutter-xl border shadow-sm flex flex-col justify-between gap-gutter-md ${
                      team.active
                        ? 'bg-light-surface-container-lowest border-light-outline-variant/60'
                        : 'bg-light-surface-container-low border-light-outline-variant/40 opacity-75'
                    }`}
                  >
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-11 h-11 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                            {getTeamMaterialIcon(team.icon)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleCateringTeamActive(team.id)}
                          className={`px-3 py-1 rounded-full font-label text-xs cursor-pointer ${
                            team.active
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-light-surface-variant text-light-on-surface-variant'
                          }`}
                        >
                          {team.active ? 'Active Duty' : 'Off-Duty / Stand-By'}
                        </button>
                      </div>

                      <div>
                        <h3 className="font-title text-title-md text-light-on-surface">
                          {team.name}
                        </h3>
                        <p className="font-label text-xs text-light-secondary mt-0.5">
                          Lead Captain: {team.captainName}
                        </p>
                      </div>

                      <div className="rounded-md bg-light-surface-container-low p-3 grid grid-cols-2 gap-2 border border-light-outline-variant/40">
                        <div>
                          <span className="block font-label text-[11px] text-light-on-surface-variant">
                            Crew Strength
                          </span>
                          <span className="font-mono text-title-sm font-bold text-light-primary tabular-nums">
                            {team.strengthCount} Specialists
                          </span>
                        </div>
                        <div>
                          <span className="block font-label text-[11px] text-light-on-surface-variant">
                            Max Guest Cap
                          </span>
                          <span className="font-mono text-title-sm font-bold text-light-on-surface tabular-nums">
                            Up to {team.maxGuestCapacity}
                          </span>
                        </div>
                      </div>

                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {team.specialty}
                      </p>

                      <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                        Assigned Upcoming Events: {assignedUpcoming.length}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-light-outline-variant/40 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openEditTeam(team)}
                        className="font-label text-xs text-light-primary hover:underline cursor-pointer"
                      >
                        Edit Team &amp; Strength
                      </button>
                      {resolvedTeams.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteCateringTeam(team.id)}
                          className="font-label text-xs text-light-error hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BULK & CATERING PACKAGES */}
      {tab === 'packages' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-stretch">
          {bulkPackages.map((pkg) => (
            <article
              key={pkg.id}
              className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-lg"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        redeem
                      </span>
                    </div>
                    <span className="font-label text-label-sm text-light-secondary">
                      {pkg.savingsBadge}
                    </span>
                  </div>
                  <span
                    className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm shrink-0 ${
                      pkg.active
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-light-surface-container text-light-on-surface-variant'
                    }`}
                  >
                    {pkg.active ? 'Published' : 'Hidden'}
                  </span>
                </div>
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  {pkg.title}
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1 mb-4">
                  {pkg.audience}
                </p>

                <ul className="flex flex-col gap-2 text-body-sm text-light-on-surface mb-4">
                  {pkg.includes.map((line) => (
                    <li key={line} className="flex items-start gap-2">
                      <span
                        className="material-symbols-outlined text-body-md text-success shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-gutter-md border-t border-light-outline-variant/40 flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-label text-label-md text-light-on-surface-variant">
                    Starting Price (₹)
                  </label>
                  <input
                    type="number"
                    min={500}
                    step={100}
                    value={pkg.startingPrice}
                    onChange={(e) => updateBulkPackagePrice(pkg.id, Number(e.target.value))}
                    className="w-28 px-gutter-sm py-1 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md text-right tabular-nums"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleBulkPackageActive(pkg.id)}
                    className="flex-1 py-gutter-xs px-3 rounded-full border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                  >
                    {pkg.active ? 'Hide' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditPackage(pkg)}
                    className="py-gutter-xs px-3 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteBulkPackage(pkg.id)}
                    className="py-gutter-xs px-3 rounded-full text-light-error hover:bg-light-error-container/40 font-label text-label-sm cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* TAB: POINT-TO-POINT CATERING RATE CARD & PER-GUEST PRICING ENGINE */}
      {tab === 'pricing' && (
        <div className="flex flex-col gap-gutter-lg">
          {/* Header & Live Simulator */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
            <div className="xl:col-span-7 rounded-lg bg-light-surface-container-low p-gutter-xl border border-light-outline-variant/60 flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-md bg-light-primary/10 text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    calculate
                  </span>
                </div>
                <div>
                  <h2 className="font-title text-title-md text-light-on-surface">
                    Master Per-Guest Rate Card &amp; Live Quote Engine
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                    Every per-guest rate, live counter setup fee, decor add-on, staffing rule, and bulk discount tier configured here powers the customer Storefront Live Catering Estimate in real time once saved.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm pt-2">
                <div className="rounded-md bg-light-surface-container-lowest p-3 border border-light-outline-variant/50">
                  <label className="block font-label text-[11px] text-light-on-surface-variant mb-1">
                    Min Booking Floor (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={pricingDraft.minQuoteFloor}
                    onChange={(e) =>
                      setPricingDraft((prev) => ({
                        ...prev,
                        minQuoteFloor: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-sm tabular-nums"
                  />
                </div>
                <div className="rounded-md bg-light-surface-container-lowest p-3 border border-light-outline-variant/50">
                  <label className="block font-label text-[11px] text-light-on-surface-variant mb-1">
                    Token Advance (%)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    value={pricingDraft.advancePercent}
                    onChange={(e) =>
                      setPricingDraft((prev) => ({
                        ...prev,
                        advancePercent: Math.max(5, Math.min(100, Number(e.target.value) || 25)),
                      }))
                    }
                    className="w-full px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-sm tabular-nums"
                  />
                </div>
                <div className="rounded-md bg-light-surface-container-lowest p-3 border border-light-outline-variant/50">
                  <label className="block font-label text-[11px] text-light-on-surface-variant mb-1">
                    Included Dishes
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={pricingDraft.includedDishesCount}
                    onChange={(e) =>
                      setPricingDraft((prev) => ({
                        ...prev,
                        includedDishesCount: Math.max(1, Number(e.target.value) || 4),
                      }))
                    }
                    className="w-full px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-sm tabular-nums"
                  />
                </div>
                <div className="rounded-md bg-light-surface-container-lowest p-3 border border-light-outline-variant/50">
                  <label className="block font-label text-[11px] text-light-on-surface-variant mb-1">
                    Extra Dish ₹/Guest
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={pricingDraft.extraDishPerGuestFee}
                    onChange={(e) =>
                      setPricingDraft((prev) => ({
                        ...prev,
                        extraDishPerGuestFee: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Live Verification Simulator */}
            <div className="xl:col-span-5 rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-primary/30 shadow-sm flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="font-title text-title-sm text-light-primary">
                  Live Storefront Formula Preview
                </h3>
                <span className="font-mono text-xs text-light-secondary font-semibold tabular-nums">
                  All-In: ₹{simEstimate.effectivePerGuest}/guest
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="col-span-2">
                  <label className="block font-label text-[11px] text-light-on-surface-variant mb-0.5">
                    Occasion
                  </label>
                  <select
                    value={simOccasion}
                    onChange={(e) => setSimOccasion(e.target.value)}
                    className="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-light-surface-bright font-body text-xs"
                  >
                    {pricingDraft.occasions.map((o) => (
                      <option key={o.id} value={o.label}>
                        {o.label} (₹{o.basePerPlate}/g)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-label text-[11px] text-light-on-surface-variant mb-0.5">
                    Guests
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={10000}
                    value={simGuests}
                    onChange={(e) => setSimGuests(Math.max(10, Number(e.target.value) || 50))}
                    className="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] text-light-on-surface-variant mb-0.5">
                    Counters / Decor
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      min={0}
                      max={6}
                      value={simCountersCount}
                      onChange={(e) => setSimCountersCount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-1/2 px-1.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-xs text-center tabular-nums"
                      title="Counters count"
                    />
                    <input
                      type="number"
                      min={0}
                      max={5}
                      value={simDecorCount}
                      onChange={(e) => setSimDecorCount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-1/2 px-1.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-xs text-center tabular-nums"
                      title="Decor add-ons count"
                    />
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simStaff}
                    onChange={(e) => setSimStaff(e.target.checked)}
                    className="accent-light-primary"
                  />
                  <span>Staff ({simEstimate.staffUnits}× = ₹{simEstimate.staffCost.toLocaleString('en-IN')})</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simDryIce}
                    onChange={(e) => setSimDryIce(e.target.checked)}
                    className="accent-light-primary"
                  />
                  <span>Dry-Ice (₹{simEstimate.dryIceCost.toLocaleString('en-IN')})</span>
                </label>
              </div>
              <div className="rounded-md bg-light-surface-container-low p-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                <div>
                  <span className="text-light-on-surface-variant block">
                    Menu: ₹{simEstimate.plateSubtotal.toLocaleString('en-IN')} · Gross: ₹
                    {simEstimate.grossTotal.toLocaleString('en-IN')}
                  </span>
                  {simEstimate.discountSavings > 0 && (
                    <span className="text-success font-semibold block">
                      {simEstimate.discountPct}% {simEstimate.discountTierLabel} Off: −₹
                      {simEstimate.discountSavings.toLocaleString('en-IN')}
                    </span>
                  )}
                </div>
                <div className="text-right">
                  <span className="font-display text-title-lg text-light-primary block">
                    ₹{simEstimate.estimatedQuote.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[11px] text-light-on-surface-variant">
                    {simEstimate.advancePercent}% Adv: ₹{simEstimate.advanceAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 1: Occasions, Package Inclusions & Ceremony Tradition Studio */}
          <AdminOccasionTraditionStudio
            pricingDraft={pricingDraft}
            setPricingDraft={setPricingDraft}
            onNotify={showToast}
          />

          {/* Section 1B: Full Bhojan / Banquet Food Menu Manager */}
          <AdminFoodMenuStudio
            pricingDraft={pricingDraft}
            setPricingDraft={setPricingDraft}
            onNotify={showToast}
          />

          {/* Section 2: Live Counters & Decor Add-Ons */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Live Counter Stations (Setup ₹)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setPricingDraft((prev) => ({
                      ...prev,
                      liveCounters: [
                        ...prev.liveCounters,
                        {
                          id: `ctr-${Date.now()}`,
                          name: 'New Live Station',
                          price: 3500,
                          note: 'Live chef-tended counter',
                          active: true,
                        },
                      ],
                    }))
                  }
                  className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-xs cursor-pointer"
                >
                  + Add Counter
                </button>
              </div>
              <div className="flex flex-col gap-2.5">
                {pricingDraft.liveCounters.map((ctr, idx) => (
                  <div
                    key={ctr.id}
                    className="p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant/50 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={ctr.name}
                        onChange={(e) =>
                          setPricingDraft((prev) => ({
                            ...prev,
                            liveCounters: prev.liveCounters.map((x, i) =>
                              i === idx ? { ...x, name: e.target.value } : x
                            ),
                          }))
                        }
                        className="flex-1 px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-label text-sm"
                      />
                      <span className="font-mono text-xs text-light-on-surface-variant">₹</span>
                      <input
                        type="number"
                        min={0}
                        step={100}
                        value={ctr.price}
                        onChange={(e) =>
                          setPricingDraft((prev) => ({
                            ...prev,
                            liveCounters: prev.liveCounters.map((x, i) =>
                              i === idx
                                ? { ...x, price: Math.max(0, Number(e.target.value) || 0) }
                                : x
                            ),
                          }))
                        }
                        className="w-24 px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-sm text-right tabular-nums"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={ctr.note}
                        onChange={(e) =>
                          setPricingDraft((prev) => ({
                            ...prev,
                            liveCounters: prev.liveCounters.map((x, i) =>
                              i === idx ? { ...x, note: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder="Station highlights..."
                        className="flex-1 px-2 py-1 rounded border border-light-outline-variant/70 bg-light-surface-bright font-body text-xs"
                      />
                      <label className="inline-flex items-center gap-1 font-label text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ctr.active}
                          onChange={(e) =>
                            setPricingDraft((prev) => ({
                              ...prev,
                              liveCounters: prev.liveCounters.map((x, i) =>
                                i === idx ? { ...x, active: e.target.checked } : x
                              ),
                            }))
                          }
                          className="accent-light-primary"
                        />
                        <span>Active</span>
                      </label>
                      {pricingDraft.liveCounters.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPricingDraft((prev) => ({
                              ...prev,
                              liveCounters: prev.liveCounters.filter((_, i) => i !== idx),
                            }))
                          }
                          className="font-label text-xs text-light-error hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Decor &amp; Stage Enhancements (₹)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setPricingDraft((prev) => ({
                      ...prev,
                      decorAddons: [
                        ...prev.decorAddons,
                        {
                          id: `dec-${Date.now()}`,
                          name: 'New Decor Enhancement',
                          price: 2000,
                          active: true,
                        },
                      ],
                    }))
                  }
                  className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-xs cursor-pointer"
                >
                  + Add Decor
                </button>
              </div>
              <div className="flex flex-col gap-2.5">
                {pricingDraft.decorAddons.map((dec, idx) => (
                  <div
                    key={dec.id}
                    className="p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant/50 flex flex-wrap items-center gap-2"
                  >
                    <input
                      type="text"
                      value={dec.name}
                      onChange={(e) =>
                        setPricingDraft((prev) => ({
                          ...prev,
                          decorAddons: prev.decorAddons.map((x, i) =>
                            i === idx ? { ...x, name: e.target.value } : x
                          ),
                        }))
                      }
                      className="flex-1 min-w-[180px] px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-label text-sm"
                    />
                    <span className="font-mono text-xs text-light-on-surface-variant">₹</span>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={dec.price}
                      onChange={(e) =>
                        setPricingDraft((prev) => ({
                          ...prev,
                          decorAddons: prev.decorAddons.map((x, i) =>
                            i === idx ? { ...x, price: Math.max(0, Number(e.target.value) || 0) } : x
                          ),
                        }))
                      }
                      className="w-24 px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-sm text-right tabular-nums"
                    />
                    <label className="inline-flex items-center gap-1 font-label text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dec.active}
                        onChange={(e) =>
                          setPricingDraft((prev) => ({
                            ...prev,
                            decorAddons: prev.decorAddons.map((x, i) =>
                              i === idx ? { ...x, active: e.target.checked } : x
                            ),
                          }))
                        }
                        className="accent-light-primary"
                      />
                      <span>Active</span>
                    </label>
                    {pricingDraft.decorAddons.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPricingDraft((prev) => ({
                            ...prev,
                            decorAddons: prev.decorAddons.filter((_, i) => i !== idx),
                          }))
                        }
                        className="font-label text-xs text-light-error hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-light-outline-variant/50 flex flex-col gap-2">
                <h4 className="font-title text-title-sm text-light-on-surface">
                  Uniformed Staff &amp; Dry-Ice Cold Chain Charges
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <label className="block font-label text-[11px] text-light-on-surface-variant mb-0.5">
                      Guests / Team
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={500}
                      value={pricingDraft.staffBatchSize}
                      onChange={(e) =>
                        setPricingDraft((prev) => ({
                          ...prev,
                          staffBatchSize: Math.max(10, Number(e.target.value) || 60),
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-light-surface-bright font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-[11px] text-light-on-surface-variant mb-0.5">
                      Rate / Team (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={pricingDraft.staffPerBatchRate}
                      onChange={(e) =>
                        setPricingDraft((prev) => ({
                          ...prev,
                          staffPerBatchRate: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-light-surface-bright font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-[11px] text-light-on-surface-variant mb-0.5">
                      Min Staff Fee (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={pricingDraft.staffMinCharge}
                      onChange={(e) =>
                        setPricingDraft((prev) => ({
                          ...prev,
                          staffMinCharge: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-light-surface-bright font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-[11px] text-light-on-surface-variant mb-0.5">
                      Dry-Ice Backup (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={pricingDraft.dryIceCharge}
                      onChange={(e) =>
                        setPricingDraft((prev) => ({
                          ...prev,
                          dryIceCharge: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded border border-light-outline-variant bg-light-surface-bright font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Serving Styles & Bulk Guest Volume Discounts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 flex flex-col gap-3">
              <h3 className="font-title text-title-md text-light-on-surface">
                Serving Styles &amp; Per-Guest Delta (+₹/guest)
              </h3>
              <div className="flex flex-col gap-2.5">
                {pricingDraft.servingStyles.map((st, idx) => (
                  <div
                    key={st.style}
                    className="p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant/50 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-sm font-semibold text-light-on-surface">
                        {st.style}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-light-on-surface-variant">+₹/g</span>
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          value={st.perGuestDelta}
                          onChange={(e) =>
                            setPricingDraft((prev) => ({
                              ...prev,
                              servingStyles: prev.servingStyles.map((x, i) =>
                                i === idx
                                  ? { ...x, perGuestDelta: Math.max(0, Number(e.target.value) || 0) }
                                  : x
                              ),
                            }))
                          }
                          className="w-20 px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-sm text-right tabular-nums"
                        />
                        <label className="inline-flex items-center gap-1 font-label text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={st.active}
                            onChange={(e) =>
                              setPricingDraft((prev) => ({
                                ...prev,
                                servingStyles: prev.servingStyles.map((x, i) =>
                                  i === idx ? { ...x, active: e.target.checked } : x
                                ),
                              }))
                            }
                            className="accent-light-primary"
                          />
                          <span>Active</span>
                        </label>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={st.note}
                      onChange={(e) =>
                        setPricingDraft((prev) => ({
                          ...prev,
                          servingStyles: prev.servingStyles.map((x, i) =>
                            i === idx ? { ...x, note: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Serving style customer note..."
                      className="w-full px-2.5 py-1 rounded border border-light-outline-variant/70 bg-light-surface-bright font-body text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Bulk Guest Volume Discount Tiers
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setPricingDraft((prev) => ({
                      ...prev,
                      discountTiers: [
                        ...prev.discountTiers,
                        { id: `tier-${Date.now()}`, minGuests: 1500, label: 'Mega Gala', discountPct: 28 },
                      ],
                    }))
                  }
                  className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-xs cursor-pointer"
                >
                  + Add Tier
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {pricingDraft.discountTiers.map((tier, idx) => (
                  <div
                    key={tier.id}
                    className="p-2.5 rounded-md bg-light-surface-container-low border border-light-outline-variant/50 flex flex-wrap items-center gap-2 text-xs"
                  >
                    <input
                      type="number"
                      min={10}
                      max={10000}
                      value={tier.minGuests}
                      onChange={(e) =>
                        setPricingDraft((prev) => ({
                          ...prev,
                          discountTiers: prev.discountTiers.map((x, i) =>
                            i === idx ? { ...x, minGuests: Math.max(10, Number(e.target.value) || 10) } : x
                          ),
                        }))
                      }
                      className="w-20 px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-right tabular-nums"
                      title="Min guests threshold"
                    />
                    <span className="text-light-on-surface-variant">+ guests</span>
                    <input
                      type="text"
                      value={tier.label}
                      onChange={(e) =>
                        setPricingDraft((prev) => ({
                          ...prev,
                          discountTiers: prev.discountTiers.map((x, i) =>
                            i === idx ? { ...x, label: e.target.value } : x
                          ),
                        }))
                      }
                      className="flex-1 min-w-[120px] px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-label"
                    />
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={tier.discountPct}
                      onChange={(e) =>
                        setPricingDraft((prev) => ({
                          ...prev,
                          discountTiers: prev.discountTiers.map((x, i) =>
                            i === idx
                              ? { ...x, discountPct: Math.max(0, Math.min(60, Number(e.target.value) || 0)) }
                              : x
                          ),
                        }))
                      }
                      className="w-16 px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-right tabular-nums"
                    />
                    <span className="font-mono">% off</span>
                    {pricingDraft.discountTiers.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPricingDraft((prev) => ({
                            ...prev,
                            discountTiers: prev.discountTiers.filter((_, i) => i !== idx),
                          }))
                        }
                        className="font-label text-xs text-light-error hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <label className="inline-flex items-center gap-2 font-body text-xs text-light-on-surface pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pricingDraft.discountAppliesToFixedAddons}
                  onChange={(e) =>
                    setPricingDraft((prev) => ({
                      ...prev,
                      discountAppliesToFixedAddons: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-light-primary"
                />
                <span>
                  Apply bulk discount % across full bill (menu + counters + decor + staff); uncheck to apply discount only to per-guest plates.
                </span>
              </label>
            </div>
          </div>

          {/* 5. Gate-to-Stage Event Infrastructure Menu, Designs & Prices */}
          <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-title text-title-lg text-light-on-surface">
                  Gate-to-Stage Flowers, Couple Sofa, Lighting, Climate, Silent DG &amp; Media List
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Customers browse and add these items directly while customizing Catering. Click &ldquo;Save &amp; Sync Live&rdquo; above after editing.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setPricingDraft((prev) => ({
                    ...prev,
                    infraCatalog: [
                      ...(Array.isArray(prev.infraCatalog) && prev.infraCatalog.length > 0
                        ? prev.infraCatalog
                        : DEFAULT_CATERING_INFRA_CATALOG),
                      {
                        id: `inf-${Date.now()}`,
                        category: activeAdminInfraCat,
                        name: 'New Gate / Stage / Utility Setup',
                        designStyle: 'Describe visual design, floral freshness, or rig rating',
                        price: 3500,
                        unitLabel: 'per setup',
                        materialSpec: 'Premium Grade Spec',
                        icon: 'sparkles',
                        active: true,
                      },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  add
                </span>
                <span>Add Setup Item</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {CATERING_INFRA_CATEGORY_META.map((cat) => {
                const active = activeAdminInfraCat === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveAdminInfraCat(cat.id)}
                    className={`px-3.5 py-1.5 rounded-full font-label text-xs border transition-colors cursor-pointer ${
                      active
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface hover:border-light-primary'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(Array.isArray(pricingDraft.infraCatalog) && pricingDraft.infraCatalog.length > 0
                ? pricingDraft.infraCatalog
                : DEFAULT_CATERING_INFRA_CATALOG
              )
                .filter((it) => it.category === activeAdminInfraCat)
                .map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-md bg-light-surface-container-low border border-light-outline-variant/60 flex flex-col gap-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          setPricingDraft((prev) => ({
                            ...prev,
                            infraCatalog: prev.infraCatalog.map((x) =>
                              x.id === item.id ? { ...x, name: e.target.value } : x
                            ),
                          }))
                        }
                        className="flex-1 px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-title font-bold text-xs"
                      />
                      <label className="inline-flex items-center gap-1 font-label text-[11px] cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={item.active}
                          onChange={(e) =>
                            setPricingDraft((prev) => ({
                              ...prev,
                              infraCatalog: prev.infraCatalog.map((x) =>
                                x.id === item.id ? { ...x, active: e.target.checked } : x
                              ),
                            }))
                          }
                          className="accent-light-primary"
                        />
                        <span>Active</span>
                      </label>
                    </div>

                    <input
                      type="text"
                      value={item.designStyle}
                      onChange={(e) =>
                        setPricingDraft((prev) => ({
                          ...prev,
                          infraCatalog: prev.infraCatalog.map((x) =>
                            x.id === item.id ? { ...x, designStyle: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Design look, flower freshness, or technical capacity"
                      className="w-full px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-bright text-xs"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        value={item.price}
                        onChange={(e) =>
                          setPricingDraft((prev) => ({
                            ...prev,
                            infraCatalog: prev.infraCatalog.map((x) =>
                              x.id === item.id
                                ? { ...x, price: Math.max(0, Number(e.target.value) || 0) }
                                : x
                            ),
                          }))
                        }
                        className="w-24 px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright font-mono text-right tabular-nums"
                      />
                      <input
                        type="text"
                        value={item.unitLabel}
                        onChange={(e) =>
                          setPricingDraft((prev) => ({
                            ...prev,
                            infraCatalog: prev.infraCatalog.map((x) =>
                              x.id === item.id ? { ...x, unitLabel: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder="per setup"
                        className="flex-1 min-w-[90px] px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright text-xs"
                      />
                      <input
                        type="text"
                        value={item.materialSpec || ''}
                        onChange={(e) =>
                          setPricingDraft((prev) => ({
                            ...prev,
                            infraCatalog: prev.infraCatalog.map((x) =>
                              x.id === item.id ? { ...x, materialSpec: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder="Material grade"
                        className="flex-1 min-w-[110px] px-2 py-1 rounded border border-light-outline-variant bg-light-surface-bright text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPricingDraft((prev) => ({
                            ...prev,
                            infraCatalog: prev.infraCatalog.filter((x) => x.id !== item.id),
                          }))
                        }
                        className="font-label text-xs text-light-error hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* 6. Editable Admin-Safe Legal Policy, Advance Lock & Damage Liability Disclaimer */}
          <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-title text-title-lg text-light-on-surface">
                  Editable Booking Policy, Advance Lock &amp; Damage Liability Disclaimer (Admin Safe-Zone)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Protects Admin from property/equipment damage liability. Shown with a mandatory acceptance checkbox before customers lock a package.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 font-label text-xs text-light-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={pricingDraft.requirePolicyAcceptance}
                  onChange={(e) =>
                    setPricingDraft((prev) => ({
                      ...prev,
                      requirePolicyAcceptance: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-light-primary"
                />
                <span>Mandatory Acceptance Before Booking</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-label font-semibold text-light-on-surface mb-1">
                  Policy Headline
                </label>
                <input
                  type="text"
                  value={pricingDraft.bookingPolicyTitle}
                  onChange={(e) =>
                    setPricingDraft((prev) => ({
                      ...prev,
                      bookingPolicyTitle: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright text-sm"
                />
              </div>
              <div>
                <label className="block font-label font-semibold text-light-on-surface mb-1">
                  Advance Payment Lock Guarantee Note
                </label>
                <input
                  type="text"
                  value={pricingDraft.advanceLockNote}
                  onChange={(e) =>
                    setPricingDraft((prev) => ({
                      ...prev,
                      advanceLockNote: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block font-label text-xs font-semibold text-light-on-surface mb-1">
                Damage Responsibility &amp; Legal Disclaimer Clause (Fully Editable)
              </label>
              <textarea
                rows={4}
                value={pricingDraft.damageResponsibilityClause}
                onChange={(e) =>
                  setPricingDraft((prev) => ({
                    ...prev,
                    damageResponsibilityClause: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface-bright text-sm leading-relaxed"
              />
            </div>
          </div>

          <AdminCateringOptionsStudio
            pricingDraft={pricingDraft}
            setPricingDraft={setPricingDraft}
            onNotify={showToast}
          />
        </div>
      )}

      {/* TAB 3: EVENT DECORATION SUPPLIES STORE */}
      {tab === 'decor' && (
        <div className="flex flex-col gap-gutter-md">
          <div className="rounded-lg bg-light-surface-container-low p-gutter-lg border border-light-outline-variant/60 flex items-start gap-3">
            <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                celebration
              </span>
            </div>
            <div>
              <h2 className="font-title text-title-md text-light-on-surface">
                Landing Page Party &amp; Celebration Decoration Store
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                Items published here appear directly on your customer Landing Page so guests buying cakes &amp; gelato for Birthdays, Anniversaries, Weddings, or Baby Showers can purchase complete decoration supplies in one order.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg items-stretch">
            {decorItems.map((item) => (
              <article
                key={item.id}
                className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[4/3] w-full bg-light-surface-container-low relative overflow-hidden">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover ${item.available ? '' : 'opacity-45 grayscale'}`}
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-light-surface-variant/60 to-light-surface-container-low text-light-primary p-4 text-center">
                        <span className="material-symbols-outlined text-display-md mb-2" aria-hidden="true">
                          celebration
                        </span>
                        <span className="font-label text-label-md">{item.occasion} Decor</span>
                      </div>
                    )}
                    <span className="absolute top-3 left-3 px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-sm">
                      {item.occasion}
                    </span>
                  </div>

                  <div className="p-gutter-lg flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-title text-title-md text-light-on-surface leading-snug">
                        {item.name}
                      </h3>
                      <div className="text-right shrink-0">
                        <span className="font-mono text-title-md font-bold text-light-primary tabular-nums block">
                          ₹{item.price}
                        </span>
                        {item.mrp && item.mrp > item.price && (
                          <span className="font-mono text-[11px] text-light-outline tabular-nums block">
                            <span className="line-through">MRP ₹{item.mrp}</span>
                            {' · '}
                            <span className="text-success font-semibold">
                              {Math.round(((item.mrp - item.price) / item.mrp) * 100)}% OFF
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <label className="font-label text-[11px] font-semibold text-light-on-surface-variant shrink-0">
                        Category Tag:
                      </label>
                      <select
                        value={item.category ?? 'Complete Theme Kits'}
                        onChange={(e) =>
                          updateDecorItem({
                            ...item,
                            category: e.target.value as DecorCategory,
                          })
                        }
                        aria-label={`Category tag for ${item.name}`}
                        className="flex-1 min-w-0 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-xs text-light-on-surface cursor-pointer"
                      >
                        {DECOR_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="font-label text-label-sm text-light-secondary mt-0.5">
                      {item.unit} · Stock: {item.stockQty} left
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {item.description}
                    </p>
                    {item.includesList && item.includesList.length > 0 && (
                      <p className="font-body text-xs text-light-on-surface-variant/85 mt-0.5">
                        Includes: {item.includesList.slice(0, 3).join(' · ')}
                      </p>
                    )}
                    {item.variants && item.variants.length > 0 && (
                      <p className="font-mono text-[11px] text-light-primary mt-0.5">
                        {item.variants.length} pack variant{item.variants.length > 1 ? 's' : ''} configured
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleDecorItemAvailable(item.id)}
                      className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer ${
                        item.available
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-error-container text-light-on-error-container'
                      }`}
                    >
                      {item.available ? 'Live on Storefront' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleDecorItemFeatured(item.id)}
                      className={`px-2.5 py-1 rounded-full font-label text-xs cursor-pointer ${
                        item.featured
                          ? 'bg-warning-container text-on-warning-container font-semibold'
                          : 'bg-white border border-light-outline-variant text-light-on-surface-variant'
                      }`}
                    >
                      {item.featured ? '★ Featured' : 'Feature'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditDecor(item)}
                      className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDecorItem(item.id)}
                      className="font-label text-label-sm text-light-error hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: GIFT, BIRTHDAY AGE-GROUP & EDUCATIONAL STUDENT STORE */}
      {tab === 'gifts' && (
        <div className="flex flex-col gap-gutter-md">
          <div className="rounded-lg bg-light-surface-container-low p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  card_giftcard
                </span>
              </div>
              <div>
                <h2 className="font-title text-title-md text-light-on-surface">
                  Gift Materials Upload, MRP vs Offer Price &amp; Age-Group Store
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                  Upload new gift photos, set MRP &amp; Offer Price, and assign Occasion &amp; Birthday Age Groups (Kids, Junior, Tweens, Students, Parents) synced live to your Storefront Gift Finder.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openAddGift()}
              className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
            >
              + Add Gift Box
            </button>
          </div>

          <input
            ref={giftQuickFileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            onChange={handleQuickGiftFileUpload}
            className="hidden"
          />

          <div
            role="button"
            tabIndex={0}
            aria-label="Drag and drop or click to upload a new Gift Box photo"
            onClick={() => giftQuickFileRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                giftQuickFileRef.current?.click();
              }
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDraggingGiftQuick(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isDraggingGiftQuick) setIsDraggingGiftQuick(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
              setIsDraggingGiftQuick(false);
            }}
            onDrop={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDraggingGiftQuick(false);
              const file = e.dataTransfer?.files?.[0];
              if (file) await processGiftImageFile(file, true);
            }}
            className={`rounded-lg border-2 border-dashed p-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-3 transition-all cursor-pointer ${
              isDraggingGiftQuick
                ? 'border-light-primary bg-light-secondary-container/40 ring-2 ring-light-primary/20'
                : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary'
            }`}
          >
            <div className="flex items-center gap-3 text-center sm:text-left">
              <div className="w-11 h-11 rounded-full bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  add_photo_alternate
                </span>
              </div>
              <div>
                <p className="font-title text-title-sm text-light-on-surface">
                  {uploadingGiftPhoto
                    ? 'Uploading Gift Photo to ImageKit Cloud...'
                    : isDraggingGiftQuick
                      ? 'Drop Gift Material Photo Here to Launch Editor!'
                      : 'Drag & Drop Gift Box Photo Here (or Click to Upload New Gift Item)'}
                </p>
                <p className="font-body text-xs text-light-on-surface-variant">
                  Uploads directly to ImageKit Cloud (HTTPS URL saved — never Base64) &amp; launches the Gift Box editor.
                </p>
              </div>
            </div>
            <span className="px-3.5 py-1.5 rounded-full border border-light-primary text-light-primary font-label text-label-sm whitespace-nowrap shrink-0">
              {uploadingGiftPhoto ? 'Uploading...' : 'Browse Photo'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg items-stretch">
            {giftItems.map((gift) => (
              <article
                key={gift.id}
                className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[4/3] w-full bg-light-surface-container-low relative overflow-hidden">
                    {gift.image ? (
                      <img
                        src={gift.image}
                        alt={gift.name}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover ${gift.available ? '' : 'opacity-45 grayscale'}`}
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-light-primary">
                        <span className="material-symbols-outlined text-display-md">card_giftcard</span>
                      </div>
                    )}
                  </div>

                  <div className="p-gutter-lg flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-label text-[11px] font-semibold text-light-secondary truncate">
                          {gift.category}
                          {gift.isEducationalSpecial ? ' · Educational Special' : ''}
                          {gift.isStudentRecommended ? ' · Student Pick' : ''}
                        </p>
                        <h3 className="font-title text-title-md text-light-on-surface leading-snug mt-0.5">
                          {gift.name}
                        </h3>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono text-title-md font-bold text-light-primary tabular-nums block">
                          ₹{gift.price}
                        </span>
                        {gift.mrp && gift.mrp > gift.price && (
                          <span className="font-mono text-[11px] text-light-outline tabular-nums block">
                            <span className="line-through">MRP ₹{gift.mrp}</span>
                            {' · '}
                            <span className="text-success font-semibold">
                              {Math.round(((gift.mrp - gift.price) / gift.mrp) * 100)}% OFF
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="font-label text-xs text-light-on-surface-variant">
                      Occasions: {gift.occasions.join(', ')}
                    </p>
                    <p className="font-label text-xs text-light-primary">
                      Age Groups: {gift.ageGroups.join(', ')}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2">
                      {gift.description}
                    </p>
                    <p className="font-mono text-[11px] text-light-outline mt-0.5">
                      {gift.unit} · Stock: {gift.stockQty} left
                      {gift.variants && gift.variants.length > 0
                        ? ` · ${gift.variants.length} pack options`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleGiftItemAvailable(gift.id)}
                      className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer ${
                        gift.available
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-error-container text-light-on-error-container'
                      }`}
                    >
                      {gift.available ? 'Live on Storefront' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleGiftItemFeatured(gift.id)}
                      className={`px-2.5 py-1 rounded-full font-label text-xs cursor-pointer ${
                        gift.featured
                          ? 'bg-warning-container text-on-warning-container font-semibold'
                          : 'bg-white border border-light-outline-variant text-light-on-surface-variant'
                      }`}
                    >
                      {gift.featured ? '★ Featured' : 'Feature'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditGift(gift)}
                      className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteGiftItem(gift.id)}
                      className="font-label text-label-sm text-light-error hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ORGANISED EVENTS GALLERY & VERIFIED CATERING FEEDBACK */}
      {tab === 'events' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg items-stretch">
          {organizedEvents.map((evt) => (
            <article
              key={evt.id}
              className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="aspect-video w-full bg-light-surface-container-low relative overflow-hidden">
                  {evt.videoUrl?.trim() ? (
                    <SlowMoVideoPlayer
                      src={evt.videoUrl}
                      poster={evt.image}
                      playbackRate={1.0}
                      className={`w-full h-full ${evt.published ? '' : 'opacity-45 grayscale'}`}
                    />
                  ) : evt.image?.trim() ? (
                    <img
                      src={evt.image}
                      alt={evt.title}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${evt.published ? '' : 'opacity-45 grayscale'}`}
                    />
                  ) : null}
                  <span className="absolute top-3 right-3 px-gutter-md py-gutter-xs rounded-full bg-light-primary/90 backdrop-blur-sm text-light-on-primary font-label text-label-sm z-10">
                    {evt.categoryTag}
                  </span>
                </div>
                <div className="p-gutter-lg flex flex-col gap-1.5">
                  <h3 className="font-title text-title-md text-light-on-surface">{evt.title}</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {evt.subtitle}
                  </p>
                  <p className="font-mono text-label-sm text-light-secondary mt-1">
                    {evt.venue} · {evt.guestCount}
                  </p>
                  <p className="font-body text-body-sm text-light-outline">{evt.setupHighlights}</p>

                  {evt.clientFeedback && (
                    <div className="mt-2 rounded-md bg-light-surface-container-low p-gutter-sm border border-light-outline-variant/40">
                      <div className="flex items-center justify-between text-label-sm">
                        <span className="font-label text-light-on-surface">
                          {evt.clientName || 'Verified Host'}
                        </span>
                        <span className="font-mono text-warning">
                          {'★'.repeat(evt.rating ?? 5)}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant italic mt-0.5">
                        &ldquo;{evt.clientFeedback}&rdquo;
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant/40 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleEventPublished(evt.id)}
                  className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer ${
                    evt.published
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-light-surface-container text-light-on-surface-variant'
                  }`}
                >
                  {evt.published ? 'Published' : 'Draft'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditEvent(evt)}
                    className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteOrganizedEvent(evt.id)}
                    className="font-label text-label-sm text-light-error hover:underline cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === 'e-invites' && <WeddingInvitesAdminTab />}

      {/* LOG COMPLETE CATERING BOOKING MODAL */}
      {showInquiryModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Log Complete Catering Booking
              </h2>
              <button
                type="button"
                onClick={() => setShowInquiryModal(false)}
                aria-label="Close"
                className="cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form
              onSubmit={handleCreateInquiry}
              className="p-gutter-xl flex flex-col gap-gutter-md overflow-y-auto"
            >
              <div className="grid grid-cols-2 gap-gutter-sm">
                <input
                  type="text"
                  required
                  value={inqName}
                  onChange={(e) => setInqName(e.target.value)}
                  placeholder="Host / Contact Name"
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
                <input
                  type="tel"
                  required
                  value={inqPhone}
                  onChange={(e) => setInqPhone(e.target.value)}
                  placeholder="Phone (+91 ...)"
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <select
                  value={inqType}
                  onChange={(e) => setInqType(e.target.value)}
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                >
                  {cateringPricing.occasions.map((occ) => (
                    <option key={occ.id} value={occ.label}>
                      {occ.label} (₹{occ.basePerPlate}/g)
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright">
                  <span className="font-label text-xs text-light-on-surface-variant">Guests:</span>
                  <input
                    type="number"
                    min={10}
                    max={10000}
                    value={inqGuestCount}
                    onChange={(e) =>
                      setInqGuestCount(Math.max(10, Math.min(10000, Number(e.target.value) || 50)))
                    }
                    className="w-full font-mono text-body-md tabular-nums bg-transparent focus:outline-none text-right"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-gutter-sm">
                <input
                  type="date"
                  value={inqDate}
                  onChange={(e) => setInqDate(e.target.value)}
                  className="px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
                <input
                  type="time"
                  value={inqTime}
                  onChange={(e) => setInqTime(e.target.value)}
                  className="px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
                <input
                  type="number"
                  value={inqQuote}
                  onChange={(e) => {
                    setInqAutoQuote(false);
                    setInqQuote(e.target.value);
                  }}
                  placeholder="Quote ₹"
                  className="px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
              </div>

              <div className="rounded-md bg-light-surface-container-low px-3 py-2 border border-light-outline-variant/50 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-light-on-surface-variant tabular-nums">
                  Formula: ₹{modalEstimate.estimatedQuote.toLocaleString('en-IN')} total · ₹
                  {modalEstimate.effectivePerGuest}/guest all-in
                  {modalEstimate.discountPct > 0 ? ` (${modalEstimate.discountPct}% off)` : ''}
                </span>
                {!inqAutoQuote && (
                  <button
                    type="button"
                    onClick={() => {
                      setInqAutoQuote(true);
                      setInqQuote(String(modalEstimate.estimatedQuote));
                    }}
                    className="font-label text-xs text-light-primary hover:underline cursor-pointer"
                  >
                    Use Formula ₹
                  </button>
                )}
              </div>

              {/* Same-Date Availability & Team Assignment Selector */}
              <div
                className={`rounded-md p-3 border flex flex-col gap-2 ${
                  inqDateAvailability.isDateFull
                    ? 'bg-light-error-container/30 border-light-error/40'
                    : 'bg-light-surface-container-low border-light-outline-variant/60'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 font-label font-semibold tabular-nums ${
                      inqDateAvailability.isDateFull ? 'text-light-error' : 'text-light-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      {inqDateAvailability.isDateFull ? 'warning' : 'groups'}
                    </span>
                    <span>
                      {inqDate}: {inqDateAvailability.availableTeams.length} of{' '}
                      {inqDateAvailability.activeTeamsCount} Handling Teams Vacant (
                      {inqDateAvailability.freeCrewStrength} Specialists Ready)
                    </span>
                  </span>
                </div>
                <select
                  value={inqTeamId}
                  onChange={(e) => setInqTeamId(e.target.value)}
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-xs"
                >
                  <option value="">
                    Auto-Assign Best Available Team (
                    {inqDateAvailability.availableTeams[0]
                      ? `${inqDateAvailability.availableTeams[0].name} · ${inqDateAvailability.availableTeams[0].strengthCount} Crew`
                      : 'Waitlist / None Free'}
                    )
                  </option>
                  {resolvedTeams.map((team) => {
                    const busyOnDate = inqDateAvailability.engagedTeams.some(
                      (slot) => slot.team.id === team.id
                    );
                    return (
                      <option key={team.id} value={team.id}>
                        {team.name} — {team.strengthCount} Crew (Up to {team.maxGuestCapacity}g)
                        {busyOnDate ? ' [Already Engaged on Date]' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <input
                  type="text"
                  value={inqVenue}
                  onChange={(e) => setInqVenue(e.target.value)}
                  placeholder="Venue Address"
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
                <select
                  value={inqVenueType}
                  onChange={(e) => setInqVenueType(e.target.value as BulkInquiry['venueType'])}
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                >
                  <option value="Home / Terrace">Home / Terrace</option>
                  <option value="Banquet Hall">Banquet Hall</option>
                  <option value="Lawn / Outdoor">Lawn / Outdoor</option>
                  <option value="Office / Campus">Office / Campus</option>
                </select>
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1.5">
                  Live Catering Counters &amp; Food Stations
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {cateringPricing.liveCounters
                    .filter((c) => c.active)
                    .map((opt) => {
                      const active = inqCounters.includes(opt.name);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleItemInList(opt.name, setInqCounters)}
                          className={`px-2.5 py-1 rounded-md border font-label text-label-sm cursor-pointer ${
                            active
                              ? 'bg-light-primary text-light-on-primary border-light-primary'
                              : 'bg-light-surface-bright text-light-on-surface-variant border-light-outline-variant'
                          }`}
                        >
                          {opt.name} (+₹{opt.price.toLocaleString('en-IN')})
                        </button>
                      );
                    })}
                </div>
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1.5">
                  Decoration &amp; Styling Add-ons
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {cateringPricing.decorAddons
                    .filter((d) => d.active)
                    .map((opt) => {
                      const active = inqDecorAddons.includes(opt.name);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleItemInList(opt.name, setInqDecorAddons)}
                          className={`px-2.5 py-1 rounded-md border font-label text-label-sm cursor-pointer ${
                            active
                              ? 'bg-light-secondary text-light-on-secondary border-light-secondary'
                              : 'bg-light-surface-bright text-light-on-surface-variant border-light-outline-variant'
                          }`}
                        >
                          {opt.name} (+₹{opt.price.toLocaleString('en-IN')})
                        </button>
                      );
                    })}
                </div>
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1.5">Dietary Requirements</label>
                <div className="flex flex-wrap gap-1.5">
                  {DIETARY_CATERING_OPTIONS.map((opt) => {
                    const active = inqDietary.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleItemInList(opt, setInqDietary)}
                        className={`px-2.5 py-1 rounded-md border font-label text-label-sm cursor-pointer ${
                          active
                            ? 'bg-success-container text-on-success-container border-success/40'
                            : 'bg-light-surface-bright text-light-on-surface-variant border-light-outline-variant'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm items-center">
                <select
                  value={inqServingStyle}
                  onChange={(e) =>
                    setInqServingStyle(e.target.value as BulkInquiry['servingStyle'])
                  }
                  className="px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                >
                  {cateringPricing.servingStyles
                    .filter((s) => s.active)
                    .map((s) => (
                      <option key={s.style} value={s.style}>
                        {s.style}
                        {s.perGuestDelta > 0 ? ` (+₹${s.perGuestDelta}/g)` : ''}
                      </option>
                    ))}
                </select>
                <label className="flex items-center gap-1.5 font-body text-body-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inqStaff}
                    onChange={(e) => setInqStaff(e.target.checked)}
                    className="w-4 h-4 accent-light-primary"
                  />
                  <span>Uniformed Staff</span>
                </label>
                <label className="flex items-center gap-1.5 font-body text-body-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inqDryIce}
                    onChange={(e) => setInqDryIce(e.target.checked)}
                    className="w-4 h-4 accent-light-primary"
                  />
                  <span>Dry-Ice Backup</span>
                </label>
              </div>

              <textarea
                rows={2}
                value={inqNotes}
                onChange={(e) => setInqNotes(e.target.value)}
                placeholder="Custom cake inscriptions, flavor notes, venue access instructions..."
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInquiryModal(false)}
                  className="px-4 py-2 font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  Save Catering Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT PACKAGE MODAL */}
      {showPkgModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {editingPkg ? 'Edit Catering Package' : 'Add Catering Package'}
              </h2>
              <button type="button" onClick={() => setShowPkgModal(false)} className="cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSavePackage} className="p-gutter-xl flex flex-col gap-gutter-md">
              <input
                type="text"
                required
                value={pkgTitle}
                onChange={(e) => setPkgTitle(e.target.value)}
                placeholder="Package Title"
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <input
                type="text"
                value={pkgAudience}
                onChange={(e) => setPkgAudience(e.target.value)}
                placeholder="Audience (e.g. 50–100 Guests · Weddings)"
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <div className="grid grid-cols-2 gap-gutter-sm">
                <input
                  type="text"
                  value={pkgBadge}
                  onChange={(e) => setPkgBadge(e.target.value)}
                  placeholder="Savings Badge"
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
                <input
                  type="number"
                  required
                  min={500}
                  value={pkgPrice}
                  onChange={(e) => setPkgPrice(e.target.value)}
                  placeholder="Starting Price ₹"
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">
                  Included Items (one per line)
                </label>
                <textarea
                  rows={4}
                  value={pkgIncludesText}
                  onChange={(e) => setPkgIncludesText(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowPkgModal(false)} className="px-4 py-2 font-label text-label-md cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer">
                  Save Package
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT DECORATION ITEM MODAL */}
      {showDecorModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {editingDecor ? 'Edit Decoration Item' : 'Add Party Decoration Supply'}
              </h2>
              <button type="button" onClick={() => setShowDecorModal(false)} className="cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveDecor} className="p-gutter-xl space-y-3.5 overflow-y-auto flex-1 min-h-0">
              <input
                ref={decorFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                onChange={handleDecorImageUpload}
                className="hidden"
              />
              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingDecorPhoto(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isDraggingDecorPhoto) setIsDraggingDecorPhoto(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                  setIsDraggingDecorPhoto(false);
                }}
                onDrop={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingDecorPhoto(false);
                  const file = e.dataTransfer?.files?.[0];
                  if (file) await processDecorImageFile(file);
                }}
                className={`rounded-lg border-2 border-dashed p-3 flex flex-col sm:flex-row sm:items-center gap-gutter-md w-full min-w-0 transition-colors ${
                  isDraggingDecorPhoto
                    ? 'border-light-primary bg-light-secondary-container/35'
                    : 'border-light-outline-variant bg-light-surface-container-low/60'
                }`}
              >
                <div className="w-24 aspect-[4/3] rounded-md overflow-hidden border border-light-outline-variant bg-light-surface-container-low shrink-0">
                  {decorImage ? (
                    <img src={decorImage} alt="Preview" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-light-outline">
                      <span className="material-symbols-outlined">celebration</span>
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-1.5 w-full sm:flex-1 min-w-0 max-w-full">
                  <button
                    type="button"
                    disabled={uploadingDecorPhoto}
                    onClick={() => decorFileRef.current?.click()}
                    className="self-start max-w-full px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer disabled:opacity-60"
                  >
                    {uploadingDecorPhoto
                      ? 'Uploading to ImageKit Cloud...'
                      : isDraggingDecorPhoto
                        ? 'Drop Decor Photo Now!'
                        : decorImage
                          ? 'Drag & Drop or Change Photo'
                          : 'Drag & Drop or Upload PNG / JPEG'}
                  </button>
                  <span className="text-[10px] text-light-on-surface-variant break-words">
                    PC Drag &amp; Drop uploads directly to ImageKit Cloud (HTTPS URL saved).
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { label: 'Theme Kit', url: IMG_DECOR_KIT },
                      { label: 'Balloon Arch', url: IMG_DECOR_ARCH_NEON },
                      { label: 'Table & Topper', url: IMG_DECOR_TABLE_TOPPER },
                    ].map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setDecorImage(preset.url)}
                        className="px-2 py-0.5 rounded border border-light-outline-variant text-[10px] font-label bg-white cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <ImageUrlInputBar
                    compact
                    className="mt-1"
                    placeholder="Or paste decor image URL (Cloudinary / R2 / ImageKit)..."
                    initialValue={decorImage && !decorImage.startsWith('data:') ? decorImage : ''}
                    onApply={(url, provider) => {
                      setDecorImage(url);
                      showToast(`Decor photo URL applied (${provider})`);
                    }}
                    onError={(msg) => showToast(msg)}
                  />
                </div>
              </div>
              <input
                type="text"
                required
                value={decorName}
                onChange={(e) => setDecorName(e.target.value)}
                placeholder="Decoration Kit / Supply Name"
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                <div>
                  <label className="block font-label text-[11px] mb-1">
                    Landing Category Tag *
                  </label>
                  <select
                    value={decorCategory}
                    onChange={(e) => setDecorCategory(e.target.value as DecorCategory)}
                    className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                  >
                    {DECOR_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Occasion Tag</label>
                  <select
                    value={decorOccasion}
                    onChange={(e) => setDecorOccasion(e.target.value)}
                    className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                  >
                    <option>Birthday</option>
                    <option>Anniversary</option>
                    <option>Wedding / Engagement</option>
                    <option>Baby Shower</option>
                    <option>All Parties</option>
                  </select>
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Unit / Pack Label</label>
                  <input
                    type="text"
                    value={decorUnit}
                    onChange={(e) => setDecorUnit(e.target.value)}
                    placeholder="Unit (e.g. 1 Kit)"
                    className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-gutter-sm">
                <div>
                  <label className="block font-label text-[11px] mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={decorMrp}
                    onChange={(e) => setDecorMrp(e.target.value)}
                    placeholder="e.g. 999"
                    className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Offer Price (₹) *</label>
                  <input
                    type="number"
                    required
                    min={49}
                    value={decorPrice}
                    onChange={(e) => setDecorPrice(e.target.value)}
                    placeholder="e.g. 699"
                    className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Stock Qty</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={decorStock}
                    onChange={(e) => setDecorStock(e.target.value)}
                    placeholder="Stock Qty"
                    className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm tabular-nums"
                  />
                </div>
              </div>
              {Number(decorMrp) > Number(decorPrice) && Number(decorPrice) > 0 && (
                <p className="text-[11px] font-semibold text-success bg-success-container/35 px-3 py-1.5 rounded-md tabular-nums">
                  Storefront Display: ₹{Number(decorPrice).toLocaleString('en-IN')} · MRP{' '}
                  <span className="line-through">₹{Number(decorMrp).toLocaleString('en-IN')}</span> · Save ₹
                  {(Number(decorMrp) - Number(decorPrice)).toLocaleString('en-IN')} (
                  {Math.round(((Number(decorMrp) - Number(decorPrice)) / Number(decorMrp)) * 100)}% OFF)
                </p>
              )}
              <div>
                <label className="block font-label text-[11px] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={decorDesc}
                  onChange={(e) => setDecorDesc(e.target.value)}
                  placeholder="What makes this decoration kit special..."
                  className="w-full min-h-[80px] resize-y px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md leading-relaxed"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <div>
                  <label className="block font-label text-[11px] mb-1">
                    Inside Kit Items (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={decorIncludesText}
                    onChange={(e) => setDecorIncludesText(e.target.value)}
                    placeholder="Pastel Balloon Garland&#10;LED Neon Sign"
                    className="w-full min-h-[84px] resize-y px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-xs"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">
                    Pack Variants (Label | Extra ₹ per line)
                  </label>
                  <textarea
                    rows={3}
                    value={decorVariantsText}
                    onChange={(e) => setDecorVariantsText(e.target.value)}
                    placeholder="Standard Kit | 0&#10;Deluxe Backdrop | 400"
                    className="w-full min-h-[84px] resize-y px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-xs"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 font-label text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={decorFeatured}
                  onChange={(e) => setDecorFeatured(e.target.checked)}
                  className="w-4 h-4 accent-light-primary"
                />
                <span>Feature on Landing Page Showcase</span>
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowDecorModal(false)} className="px-4 py-2 font-label text-label-md cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer">
                  Save Decor Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT GIFT & EDUCATIONAL STORE MODAL */}
      {showGiftModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45"
          role="dialog"
          aria-modal="true"
          aria-label="Gift Box & Educational Hamper Editor"
        >
          <div className="w-full max-w-xl max-h-[92vh] flex flex-col rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {editingGift ? 'Edit Gift Box / Hamper' : 'Add New Gift & Educational Hamper'}
              </h2>
              <button type="button" onClick={() => setShowGiftModal(false)} className="cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveGift} className="p-gutter-xl space-y-3 overflow-y-auto flex-1 min-h-0">
              <input
                ref={giftFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                onChange={handleGiftImageUpload}
                className="hidden"
              />
              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingGiftModalPhoto(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isDraggingGiftModalPhoto) setIsDraggingGiftModalPhoto(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                  setIsDraggingGiftModalPhoto(false);
                }}
                onDrop={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingGiftModalPhoto(false);
                  const file = e.dataTransfer?.files?.[0];
                  if (file) await processGiftImageFile(file, false);
                }}
                className={`rounded-lg border-2 border-dashed p-3 flex flex-wrap items-center gap-gutter-md transition-colors ${
                  isDraggingGiftModalPhoto
                    ? 'border-light-primary bg-light-secondary-container/35'
                    : 'border-light-outline-variant bg-light-surface-container-low/60'
                }`}
              >
                <div className="w-24 aspect-[4/3] rounded-md overflow-hidden border border-light-outline-variant bg-light-surface-container-low shrink-0">
                  {giftImage ? (
                    <img src={giftImage} alt="Gift preview" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.5 flex-1 min-w-[200px]">
                  <button
                    type="button"
                    disabled={uploadingGiftPhoto}
                    onClick={() => giftFileRef.current?.click()}
                    className="self-start px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer disabled:opacity-60"
                  >
                    {uploadingGiftPhoto
                      ? 'Uploading to ImageKit Cloud...'
                      : isDraggingGiftModalPhoto
                        ? 'Drop Gift Photo Right Here!'
                        : 'Drag & Drop or Upload Gift Photo'}
                  </button>
                  <span className="text-[10px] text-light-on-surface-variant">
                    PC Drag &amp; Drop uploads directly to ImageKit Cloud (HTTPS URL saved).
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setGiftImage(IMG_GIFT_STUDENT_EDU)}
                      className="px-2 py-0.5 rounded border border-light-outline-variant text-[10px] font-label bg-white cursor-pointer"
                    >
                      Student &amp; STEM Hamper
                    </button>
                    <button
                      type="button"
                      onClick={() => setGiftImage(IMG_GIFT_CELEBRATION)}
                      className="px-2 py-0.5 rounded border border-light-outline-variant text-[10px] font-label bg-white cursor-pointer"
                    >
                      Luxury Chocolate Gift Box
                    </button>
                  </div>
                  <ImageUrlInputBar
                    compact
                    className="mt-1"
                    placeholder="Or paste gift image URL (Cloudinary / R2 / ImageKit)..."
                    initialValue={giftImage && !giftImage.startsWith('data:') ? giftImage : ''}
                    onApply={(url, provider) => {
                      setGiftImage(url);
                      showToast(`Gift photo URL applied (${provider})`);
                    }}
                    onError={(msg) => showToast(msg)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-[11px] mb-1">Gift Box Title *</label>
                  <input
                    type="text"
                    required
                    value={giftName}
                    onChange={(e) => setGiftName(e.target.value)}
                    placeholder="e.g. Junior Explorer STEM & Truffle Hamper"
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Gift Category *</label>
                  <select
                    value={giftCategory}
                    onChange={(e) => setGiftCategory(e.target.value as GiftCategory)}
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  >
                    {GIFT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-label text-[11px] mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={giftMrp}
                    onChange={(e) => setGiftMrp(e.target.value)}
                    placeholder="e.g. 1199"
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-white font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Offer Price (₹) *</label>
                  <input
                    type="number"
                    required
                    min={49}
                    value={giftPrice}
                    onChange={(e) => setGiftPrice(e.target.value)}
                    placeholder="e.g. 899"
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-white font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Stock Qty</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={giftStock}
                    onChange={(e) => setGiftStock(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-white font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Unit</label>
                  <input
                    type="text"
                    value={giftUnit}
                    onChange={(e) => setGiftUnit(e.target.value)}
                    placeholder="1 Gift Box"
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  />
                </div>
              </div>
              {Number(giftMrp) > Number(giftPrice) && Number(giftPrice) > 0 && (
                <p className="text-[11px] font-semibold text-success bg-success-container/35 px-3 py-1.5 rounded-md tabular-nums">
                  Customer Price Preview: ₹{Number(giftPrice).toLocaleString('en-IN')} · MRP{' '}
                  <span className="line-through">₹{Number(giftMrp).toLocaleString('en-IN')}</span> · Save ₹
                  {(Number(giftMrp) - Number(giftPrice)).toLocaleString('en-IN')} (
                  {Math.round(((Number(giftMrp) - Number(giftPrice)) / Number(giftMrp)) * 100)}% OFF)
                </p>
              )}

              <div>
                <label className="block font-label text-[11px] mb-1">
                  Target Occasions (select all that fit)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {GIFT_OCCASIONS.map((occ) => {
                    const active = giftOccasions.includes(occ);
                    return (
                      <button
                        key={occ}
                        type="button"
                        onClick={() => toggleGiftOccasionItem(occ)}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-label cursor-pointer ${
                          active
                            ? 'bg-light-primary text-light-on-primary border-light-primary'
                            : 'bg-white text-light-on-surface-variant border-light-outline-variant'
                        }`}
                      >
                        {occ}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-label text-[11px] mb-1">
                  Birthday / Recipient Age Groups (select all that fit)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {GIFT_AGE_GROUPS.map((age) => {
                    const active = giftAgeGroups.includes(age);
                    return (
                      <button
                        key={age}
                        type="button"
                        onClick={() => toggleGiftAgeItem(age)}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-label cursor-pointer ${
                          active
                            ? 'bg-light-secondary text-light-on-secondary border-light-secondary'
                            : 'bg-white text-light-on-surface-variant border-light-outline-variant'
                        }`}
                      >
                        {age}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-4 py-1">
                <label className="inline-flex items-center gap-2 text-xs font-label cursor-pointer">
                  <input
                    type="checkbox"
                    checked={giftIsEducational}
                    onChange={(e) => setGiftIsEducational(e.target.checked)}
                    className="w-4 h-4 accent-light-primary"
                  />
                  <span>Educational / STEM Gift</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-label cursor-pointer">
                  <input
                    type="checkbox"
                    checked={giftIsStudentRec}
                    onChange={(e) => setGiftIsStudentRec(e.target.checked)}
                    className="w-4 h-4 accent-light-primary"
                  />
                  <span>Student Birthday Recommended</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-label cursor-pointer">
                  <input
                    type="checkbox"
                    checked={giftFeatured}
                    onChange={(e) => setGiftFeatured(e.target.checked)}
                    className="w-4 h-4 accent-light-primary"
                  />
                  <span>Featured Showcase</span>
                </label>
              </div>

              <div>
                <label className="block font-label text-[11px] mb-1">
                  Gift Box Description (drag bottom-right corner to resize)
                </label>
                <textarea
                  rows={3}
                  value={giftDesc}
                  onChange={(e) => setGiftDesc(e.target.value)}
                  placeholder="Describe this gift box and why families & students love it..."
                  className="w-full min-h-[84px] resize-y px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-[11px] mb-1">
                    Inside Gift Box Highlights (1 per line)
                  </label>
                  <textarea
                    rows={3}
                    value={giftHighlightsText}
                    onChange={(e) => setGiftHighlightsText(e.target.value)}
                    className="w-full min-h-[88px] resize-y px-2.5 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">
                    Pack Variants (Label | Extra ₹ per line)
                  </label>
                  <textarea
                    rows={3}
                    value={giftVariantsText}
                    onChange={(e) => setGiftVariantsText(e.target.value)}
                    className="w-full min-h-[88px] resize-y px-2.5 py-2 rounded-md border border-light-outline-variant bg-white font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGiftModal(false)}
                  className="px-4 py-2 font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  Save Gift Box
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT EVENT REEL & CLIENT FEEDBACK MODAL */}
      {showEventModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md max-h-[90vh] flex flex-col rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {editingEvent ? 'Edit Event & Feedback' : 'Add Recent Event & Client Feedback'}
              </h2>
              <button type="button" onClick={() => setShowEventModal(false)} aria-label="Close" className="cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveEvent} className="p-gutter-xl space-y-3.5 overflow-y-auto flex-1 min-h-0">
              <input
                ref={evtFileRef}
                type="file"
                accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                onChange={handleEventImageUpload}
                className="hidden"
              />
              <input
                ref={evtVideoFileRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                onChange={handleEventVideoUpload}
                className="hidden"
              />

              {/* Clear Media Size Guideline Note */}
              <div className="rounded-md bg-info-container/45 border border-info/30 px-3 py-2 text-[11px] text-light-on-surface flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] text-info mt-0.5">info</span>
                <div>
                  <strong>Recommended Size:</strong> Event Photo{' '}
                  <strong>1200×900 px</strong> or <strong>16:9</strong> (PNG/JPEG, max 10 MB) ·
                  Slow-Motion Video Clip <strong>720p–1080p MP4/WebM</strong> (5–15 sec, max 25 MB).
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-gutter-md">
                  <div className="w-28 aspect-video rounded-md overflow-hidden border border-light-outline-variant shrink-0 bg-light-surface-container">
                    {evtImage?.trim() ? (
                      <img src={evtImage} alt="Event preview" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : null}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      disabled={uploadingEventPhoto}
                      onClick={() => evtFileRef.current?.click()}
                      className="px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer disabled:opacity-60"
                    >
                      {uploadingEventPhoto ? 'Uploading to ImageKit Cloud...' : 'Re-upload Photo (PNG/JPEG)'}
                    </button>
                    <span className="text-[10px] text-light-on-surface-variant">
                      Uploads directly to ImageKit Cloud (HTTPS URL saved)
                    </span>
                  </div>
                </div>
                <ImageUrlInputBar
                  compact
                  placeholder="Or paste event cover URL (Cloudinary / R2 / ImageKit)..."
                  initialValue={evtImage && !evtImage.startsWith('data:') ? evtImage : ''}
                  onApply={(url, provider) => {
                    setEvtImage(url);
                    showToast(`Event photo URL applied (${provider})`);
                  }}
                  onError={(msg) => showToast(msg)}
                />
              </div>

              {/* Event Video Clip Uploader */}
              <div className="rounded-md border border-light-outline-variant/70 bg-light-surface-container-low p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm flex items-center gap-1.5 text-light-on-surface">
                    <span className="material-symbols-outlined text-[16px] text-light-secondary">
                      videocam
                    </span>
                    Event Video Clip (Optional)
                  </span>
                </div>

                {evtVideoUrl ? (
                  <div className="flex flex-col gap-1.5">
                    <SlowMoVideoPlayer
                      src={evtVideoUrl}
                      poster={evtImage}
                      playbackRate={1.0}
                      className="h-32 w-full rounded"
                      compact
                    />
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono text-success truncate">
                        {evtVideoMeta || 'Event video attached'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => evtVideoFileRef.current?.click()}
                          className="font-label text-light-primary hover:underline cursor-pointer"
                        >
                          Replace Clip
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEvtVideoUrl(undefined);
                            setEvtVideoMeta(undefined);
                          }}
                          className="font-label text-light-error hover:underline cursor-pointer"
                        >
                          Delete Clip
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => evtVideoFileRef.current?.click()}
                    className="py-2 px-3 rounded-md border border-dashed border-light-secondary/60 text-light-secondary font-label text-label-sm hover:bg-light-secondary-container/25 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">video_call</span>
                    Upload Event Video Clip (MP4 / WebM)
                  </button>
                )}
                <ImageUrlInputBar
                  compact
                  kind="video"
                  label="Or Paste Direct Video URL (.mp4 / .webm)"
                  initialValue={evtVideoUrl && !evtVideoUrl.startsWith('data:') ? evtVideoUrl : ''}
                  onApply={(url, provider) => {
                    setEvtVideoUrl(url);
                    setEvtVideoMeta(`${provider} · Direct URL`);
                    showToast(`Event video URL applied (${provider})`);
                  }}
                  onError={(msg) => showToast(msg)}
                />
              </div>
              <input
                type="text"
                required
                value={evtTitle}
                onChange={(e) => setEvtTitle(e.target.value)}
                placeholder="Event Title"
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <input
                type="text"
                value={evtSubtitle}
                onChange={(e) => setEvtSubtitle(e.target.value)}
                placeholder="Subtitle / Setup description"
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <div className="grid grid-cols-2 gap-gutter-sm">
                <input
                  type="text"
                  value={evtVenue}
                  onChange={(e) => setEvtVenue(e.target.value)}
                  placeholder="Venue"
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
                <input
                  type="text"
                  value={evtGuests}
                  onChange={(e) => setEvtGuests(e.target.value)}
                  placeholder="Guest Count"
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <input
                  type="text"
                  value={evtTag}
                  onChange={(e) => setEvtTag(e.target.value)}
                  placeholder="Category Tag"
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
                <select
                  value={evtRating}
                  onChange={(e) => setEvtRating(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                >
                  <option value="5">★★★★★ (5/5)</option>
                  <option value="4">★★★★ (4/5)</option>
                </select>
              </div>
              <input
                type="text"
                value={evtHighlights}
                onChange={(e) => setEvtHighlights(e.target.value)}
                placeholder="Setup Highlights"
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <input
                type="text"
                value={evtClientName}
                onChange={(e) => setEvtClientName(e.target.value)}
                placeholder="Client / Host Name (for feedback)"
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <textarea
                rows={3}
                value={evtFeedback}
                onChange={(e) => setEvtFeedback(e.target.value)}
                placeholder="Verified client feedback quote..."
                className="w-full min-h-[80px] resize-y px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEventModal(false)}
                  className="px-4 py-2 font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  {editingEvent ? 'Save Changes' : 'Publish to Gallery'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT CATERING HANDLING TEAM MODAL */}
      {showTeamModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {editingTeam ? 'Edit Catering Handling Team' : 'Add Catering Handling Team'}
              </h2>
              <button
                type="button"
                onClick={() => setShowTeamModal(false)}
                aria-label="Close"
                className="cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveTeam} className="p-gutter-xl flex flex-col gap-gutter-md">
              <div>
                <label className="block font-label text-label-sm mb-1">Team Name *</label>
                <input
                  type="text"
                  required
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. Royal Shahi Gelato Brigade"
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                <div>
                  <label className="block font-label text-label-sm mb-1">Captain / Lead</label>
                  <input
                    type="text"
                    value={teamCaptain}
                    onChange={(e) => setTeamCaptain(e.target.value)}
                    placeholder="Chef / Lead Name"
                    className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm mb-1">Crew Strength</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={teamStrength}
                    onChange={(e) => setTeamStrength(e.target.value)}
                    className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm mb-1">Max Guests</label>
                  <input
                    type="number"
                    min={25}
                    max={10000}
                    step={25}
                    required
                    value={teamMaxGuests}
                    onChange={(e) => setTeamMaxGuests(e.target.value)}
                    className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1.5">Team Badge Icon</label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {TEAM_ICON_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTeamIcon(opt.value)}
                      className={`p-2 rounded-md border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                        teamIcon === opt.value
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        {opt.material}
                      </span>
                      <span className="font-label text-[10px] leading-tight text-center">
                        {opt.label.split(' ')[0]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1">
                  Station Specialty &amp; Setup Scope
                </label>
                <input
                  type="text"
                  value={teamSpecialty}
                  onChange={(e) => setTeamSpecialty(e.target.value)}
                  placeholder="e.g. Grand Weddings, Sangeet & Illuminated Live Dessert Carts"
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>

              <label className="inline-flex items-center gap-2 font-body text-body-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={teamActive}
                  onChange={(e) => setTeamActive(e.target.checked)}
                  className="w-4 h-4 accent-light-primary"
                />
                <span>Active Duty — Show Team &amp; Crew Strength on Customer Storefront</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTeamModal(false)}
                  className="px-4 py-2 font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  {editingTeam ? 'Save Team Changes' : 'Create Handling Team'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
