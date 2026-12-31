import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  ChefHat,
  Clock,
  ExternalLink,
  ImagePlus,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { ImageUrlInputBar } from '../components/common/ImageUrlInputBar';
import { ExhibitionGateScannerTab } from '../components/exhibition/ExhibitionGateScannerTab';
import { OrderDateTimeBadge } from '../components/OrderDateTimeBadge';
import { useOms } from '../context/OmsContext';
import {
  deleteExhibitionPassAdmin,
  fetchAllExhibitionPasses,
  isPassOtpActive,
  isPassStatusCheckedIn,
  isPassStatusConfirmed,
  subscribeAllExhibitionPasses,
  updateExhibitionPassStatusAdmin,
} from '../services/exhibitionPassService';
import {
  CateringPartnerBrand,
  EventOrganiserProfile,
  ExhibitionCategory,
  ExhibitionPassDoc,
  ExhibitionPresenter,
  ExhibitionRegistration,
  MasterChefProfile,
} from '../types/oms';
import {
  validateAndProcessHeroImage,
  validateAndProcessLogoImage,
  validateAndProcessProductImage,
} from '../utils/imageUpload';

type PassFilterKey = 'all' | 'pending' | 'confirmed' | 'checked_in';

interface MergedAdminPassRow {
  passId: string;
  registrationId?: string;
  kind: string;
  fullName: string;
  phone: string;
  email?: string;
  city?: string;
  brandOrHouse?: string;
  dishToPresent?: string;
  guestCount: number;
  preferredSlot?: string;
  notes?: string;
  status: 'Pending' | 'Confirmed' | 'Checked In';
  normalizedStatus: 'pending' | 'confirmed' | 'checked_in';
  otpRequested: boolean;
  entryMode?: 'free' | 'paid';
  ticketPriceInr?: number;
  createdAt: string;
  confirmedAt?: string;
  hasCloudDoc: boolean;
  hasCateringDoc: boolean;
}

type AdminTab =
  | 'overview'
  | 'gate-scanner'
  | 'presenters'
  | 'partners'
  | 'chefs'
  | 'organisers'
  | 'registrations';

const CATEGORIES: ExhibitionCategory[] = [
  'Artisanal Desserts',
  'Royal Indian & Fusion',
  'Gourmet Live Counters',
  'Specialty Brews & Mixology',
];

const PARTNER_TIERS: CateringPartnerBrand['partnershipTier'][] = [
  'Co-Host Partner',
  'Royal Catering Partner',
  'Luxury Decor & Hospitality',
  'Artisanal Beverage Ally',
];

const AVAILABILITY_OPTIONS: EventOrganiserProfile['availabilityStatus'][] = [
  'Available for Booking',
  'Limited Dates',
  'Exhibition Lead',
];

export function FoodExhibitionAdminScreen() {
  const {
    foodExhibitionConfig,
    exhibitionPresenters,
    cateringPartnerBrands,
    masterChefs,
    eventOrganisers,
    exhibitionRegistrations,
    bulkInquiries,
    updateFoodExhibitionConfig,
    addExhibitionPresenter,
    updateExhibitionPresenter,
    deleteExhibitionPresenter,
    togglePresenterApproved,
    togglePresenterFeatured,
    addCateringPartnerBrand,
    updateCateringPartnerBrand,
    deleteCateringPartnerBrand,
    toggleCateringPartnerActive,
    addMasterChef,
    updateMasterChef,
    deleteMasterChef,
    toggleMasterChefActive,
    addEventOrganiser,
    updateEventOrganiser,
    deleteEventOrganiser,
    toggleEventOrganiserActive,
    updateExhibitionRegistrationStatus,
    deleteExhibitionRegistration,
    openStorefrontSection,
    setActiveModule,
    showToast,
    activeOutlet,
  } = useOms();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [configDraft, setConfigDraft] = useState(foodExhibitionConfig);
  const [cloudPasses, setCloudPasses] = useState<ExhibitionPassDoc[]>([]);
  const [cloudPassesError, setCloudPassesError] = useState<string | null>(null);
  const [refreshingPasses, setRefreshingPasses] = useState(false);
  const [passFilter, setPassFilter] = useState<PassFilterKey>('all');
  const [busyPassId, setBusyPassId] = useState<string | null>(null);
  const [confirmDeletePassId, setConfirmDeletePassId] = useState<string | null>(null);
  const heroUploadRef = useRef<HTMLInputElement | null>(null);
  const cateringHeroUploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeAllExhibitionPasses(
      (list) => {
        setCloudPasses(list);
        setCloudPassesError(null);
      },
      (err) => {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to load exhibition passes from Firestore.';
        setCloudPassesError(msg);
      }
    );
    return () => unsub();
  }, []);

  const handleRefreshPasses = useCallback(async () => {
    setRefreshingPasses(true);
    try {
      const fresh = await fetchAllExhibitionPasses();
      setCloudPasses(fresh);
      setCloudPassesError(null);
      showToast(`Synced ${fresh.length} pass${fresh.length === 1 ? '' : 'es'} from Firestore`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to refresh passes from Firestore.';
      setCloudPassesError(msg);
      showToast(msg);
    } finally {
      setRefreshingPasses(false);
    }
  }, [showToast]);

  const handleCloudPassMutated = useCallback((updated: ExhibitionPassDoc) => {
    setCloudPasses((prev) => {
      const exists = prev.some((p) => p.passId === updated.passId);
      return exists
        ? prev.map((p) => (p.passId === updated.passId ? updated : p))
        : [updated, ...prev];
    });
  }, []);

  // Presenter form state
  const [editingPresenter, setEditingPresenter] = useState<ExhibitionPresenter | null>(null);
  const [presPavilion, setPresPavilion] = useState('Pavilion 07');
  const [presName, setPresName] = useState('');
  const [presHouse, setPresHouse] = useState('');
  const [presDish, setPresDish] = useState('');
  const [presCategory, setPresCategory] = useState<ExhibitionCategory>('Artisanal Desserts');
  const [presSlot, setPresSlot] = useState('06:00 PM – 08:30 PM');
  const [presDietary, setPresDietary] = useState('100% Pure Veg · Eggless');
  const [presNotes, setPresNotes] = useState('');
  const [presImage, setPresImage] = useState('/src/assets/images/product_dark_truffle_scoop_1797087065268.jpg');
  const presFileRef = useRef<HTMLInputElement | null>(null);

  // Partner brand form state
  const [editingPartner, setEditingPartner] = useState<CateringPartnerBrand | null>(null);
  const [brandName, setBrandName] = useState('');
  const [proprietorName, setProprietorName] = useState('');
  const [partnershipTier, setPartnershipTier] =
    useState<CateringPartnerBrand['partnershipTier']>('Royal Catering Partner');
  const [brandCity, setBrandCity] = useState('Renukoot & Sonbhadra');
  const [brandSpecialty, setBrandSpecialty] = useState('');
  const [brandYears, setBrandYears] = useState('10');
  const [brandEventsServed, setBrandEventsServed] = useState('200+ Events');
  const [brandMonogram, setBrandMonogram] = useState('RB');
  const [brandAccent, setBrandAccent] = useState('#411902');
  const [brandTagline, setBrandTagline] = useState('');
  const [brandLogoUrl, setBrandLogoUrl] = useState<string | undefined>(undefined);
  const partnerLogoRef = useRef<HTMLInputElement | null>(null);

  // Master Chef form state
  const [editingChef, setEditingChef] = useState<MasterChefProfile | null>(null);
  const [chefName, setChefName] = useState('');
  const [chefTitle, setChefTitle] = useState('Executive Master Chef');
  const [chefExp, setChefExp] = useState('12');
  const [chefSpecialty, setChefSpecialty] = useState('');
  const [chefSignature, setChefSignature] = useState('');
  const [chefDemoSlot, setChefDemoSlot] = useState('07:00 PM · Live Culinary Showcase');
  const [chefHonours, setChefHonours] = useState('');
  const [chefBio, setChefBio] = useState('');
  const [chefPhoto, setChefPhoto] = useState('/src/assets/images/master_chef_aarav_1797269102837.jpg');
  const [chefAvailable, setChefAvailable] = useState(true);
  const chefFileRef = useRef<HTMLInputElement | null>(null);

  // Event Organiser form state
  const [editingOrg, setEditingOrg] = useState<EventOrganiserProfile | null>(null);
  const [orgName, setOrgName] = useState('');
  const [orgTitle, setOrgTitle] = useState('Senior Event Organiser & Management Handler');
  const [orgSpecialty, setOrgSpecialty] = useState('');
  const [orgManaged, setOrgManaged] = useState('150');
  const [orgPhone, setOrgPhone] = useState('+91 8417990890');
  const [orgCity, setOrgCity] = useState('Renukoot · Sonbhadra');
  const [orgHighlights, setOrgHighlights] = useState('');
  const [orgPhoto, setOrgPhoto] = useState('/src/assets/images/event_organiser_rohan_1797269104893.jpg');
  const [orgStatus, setOrgStatus] =
    useState<EventOrganiserProfile['availabilityStatus']>('Available for Booking');
  const orgFileRef = useRef<HTMLInputElement | null>(null);

  const handleUploadHelper = async (
    file: File | undefined,
    kind: 'hero' | 'product' | 'logo',
    onSuccess: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const processed =
        kind === 'hero'
          ? await validateAndProcessHeroImage(file)
          : kind === 'logo'
            ? await validateAndProcessLogoImage(file)
            : await validateAndProcessProductImage(file);
      onSuccess(processed.dataUrl);
      showToast(
        `Optimized (${processed.format}): ${processed.originalSizeKb ?? processed.sizeKb} KB → ${processed.sizeKb} KB (${processed.savedPercent ?? 0}% lighter, zero quality loss)`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to optimize image');
    }
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    updateFoodExhibitionConfig(configDraft);
  };

  // Presenter CRUD handlers
  const resetPresenterForm = () => {
    setEditingPresenter(null);
    setPresPavilion(`Pavilion 0${exhibitionPresenters.length + 1}`);
    setPresName('');
    setPresHouse('');
    setPresDish('');
    setPresCategory('Artisanal Desserts');
    setPresSlot('06:00 PM – 08:30 PM');
    setPresDietary('100% Pure Veg · Eggless');
    setPresNotes('');
    setPresImage('/src/assets/images/product_dark_truffle_scoop_1797087065268.jpg');
  };

  const handleSavePresenter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presName.trim() || !presDish.trim()) return;
    if (editingPresenter) {
      updateExhibitionPresenter({
        ...editingPresenter,
        pavilionNo: presPavilion.trim(),
        presenterName: presName.trim(),
        culinaryHouse: presHouse.trim() || 'Guest Culinary House',
        signatureDish: presDish.trim(),
        category: presCategory,
        tastingSlot: presSlot.trim(),
        dietaryTag: presDietary.trim(),
        tastingNotes: presNotes.trim(),
        image: presImage,
      });
    } else {
      addExhibitionPresenter({
        pavilionNo: presPavilion.trim(),
        presenterName: presName.trim(),
        culinaryHouse: presHouse.trim() || 'Guest Culinary House',
        signatureDish: presDish.trim(),
        category: presCategory,
        tastingSlot: presSlot.trim(),
        dietaryTag: presDietary.trim(),
        tastingNotes: presNotes.trim() || 'Freshly plated tasting presentation.',
        image: presImage,
        featured: false,
        approved: true,
      });
    }
    resetPresenterForm();
  };

  // Partner Brand CRUD handlers
  const resetPartnerForm = () => {
    setEditingPartner(null);
    setBrandName('');
    setProprietorName('');
    setPartnershipTier('Royal Catering Partner');
    setBrandCity('Renukoot & Sonbhadra');
    setBrandSpecialty('');
    setBrandYears('10');
    setBrandEventsServed('200+ Events');
    setBrandMonogram('CB');
    setBrandAccent('#411902');
    setBrandTagline('');
    setBrandLogoUrl(undefined);
  };

  const handleSavePartner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim() || !proprietorName.trim()) return;
    const autoMonogram =
      brandMonogram.trim().toUpperCase().slice(0, 3) ||
      brandName
        .split(' ')
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);

    if (editingPartner) {
      updateCateringPartnerBrand({
        ...editingPartner,
        brandName: brandName.trim(),
        proprietorName: proprietorName.trim(),
        partnershipTier,
        city: brandCity.trim(),
        specialty: brandSpecialty.trim(),
        yearsActive: Math.max(1, Number(brandYears) || 5),
        eventsServed: brandEventsServed.trim(),
        monogram: autoMonogram,
        accentColor: brandAccent,
        tagline: brandTagline.trim(),
        logoUrl: brandLogoUrl,
      });
    } else {
      addCateringPartnerBrand({
        brandName: brandName.trim(),
        proprietorName: proprietorName.trim(),
        partnershipTier,
        city: brandCity.trim() || 'Renukoot',
        specialty: brandSpecialty.trim() || 'Grand Wedding & Celebration Catering',
        yearsActive: Math.max(1, Number(brandYears) || 5),
        eventsServed: brandEventsServed.trim() || '150+ Events',
        monogram: autoMonogram,
        accentColor: brandAccent,
        tagline: brandTagline.trim() || 'Trusted collaborating catering house.',
        logoUrl: brandLogoUrl,
        active: true,
      });
    }
    resetPartnerForm();
  };

  // Master Chef CRUD handlers
  const resetChefForm = () => {
    setEditingChef(null);
    setChefName('');
    setChefTitle('Executive Master Chef');
    setChefExp('12');
    setChefSpecialty('');
    setChefSignature('');
    setChefDemoSlot('07:00 PM · Live Culinary Showcase');
    setChefHonours('');
    setChefBio('');
    setChefPhoto('/src/assets/images/master_chef_aarav_1797269102837.jpg');
    setChefAvailable(true);
  };

  const handleSaveChef = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chefName.trim()) return;
    if (editingChef) {
      updateMasterChef({
        ...editingChef,
        name: chefName.trim(),
        title: chefTitle.trim(),
        experienceYears: Math.max(1, Number(chefExp) || 10),
        specialty: chefSpecialty.trim(),
        signatureCreation: chefSignature.trim(),
        demoSlot: chefDemoSlot.trim(),
        honours: chefHonours.trim(),
        bio: chefBio.trim(),
        photoUrl: chefPhoto,
        availableForCatering: chefAvailable,
      });
    } else {
      addMasterChef({
        name: chefName.trim(),
        title: chefTitle.trim() || 'Executive Master Chef',
        experienceYears: Math.max(1, Number(chefExp) || 10),
        specialty: chefSpecialty.trim() || 'Artisanal Desserts & Live Counters',
        signatureCreation: chefSignature.trim() || 'Signature Tasting Course',
        demoSlot: chefDemoSlot.trim() || '07:00 PM · Live Tasting',
        honours: chefHonours.trim() || 'Featured Culinary Master',
        bio: chefBio.trim() || 'Dedicated culinary leader curating memorable hospitality.',
        photoUrl: chefPhoto,
        availableForCatering: chefAvailable,
        active: true,
      });
    }
    resetChefForm();
  };

  // Event Organiser CRUD handlers
  const resetOrgForm = () => {
    setEditingOrg(null);
    setOrgName('');
    setOrgTitle('Lead Event Organiser & Management Handler');
    setOrgSpecialty('');
    setOrgManaged('150');
    setOrgPhone('+91 8417990890');
    setOrgCity('Renukoot · Sonbhadra');
    setOrgHighlights('');
    setOrgPhoto('/src/assets/images/event_organiser_rohan_1797269104893.jpg');
    setOrgStatus('Available for Booking');
  };

  const handleSaveOrganiser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) return;
    if (editingOrg) {
      updateEventOrganiser({
        ...editingOrg,
        name: orgName.trim(),
        agencyTitle: orgTitle.trim(),
        specialty: orgSpecialty.trim(),
        eventsManaged: Math.max(1, Number(orgManaged) || 100),
        phone: orgPhone.trim(),
        city: orgCity.trim(),
        highlights: orgHighlights.trim(),
        photoUrl: orgPhoto,
        availabilityStatus: orgStatus,
      });
    } else {
      addEventOrganiser({
        name: orgName.trim(),
        agencyTitle: orgTitle.trim() || 'Event Management Handler',
        specialty: orgSpecialty.trim() || 'Weddings, Birthdays & Exhibitions',
        eventsManaged: Math.max(1, Number(orgManaged) || 100),
        phone: orgPhone.trim() || '+91 8417990890',
        city: orgCity.trim() || 'Renukoot',
        highlights: orgHighlights.trim() || 'End-to-end event hospitality & timeline handling.',
        photoUrl: orgPhoto,
        availabilityStatus: orgStatus,
        active: true,
      });
    }
    resetOrgForm();
  };

  const mergedPasses = useMemo<MergedAdminPassRow[]>(() => {
    const map = new Map<string, MergedAdminPassRow>();

    // 1. Seed with workspaceModules/catering registrations (legacy EXH-* & presenter apps)
    for (const reg of exhibitionRegistrations) {
      const passId = (reg.linkedPassId || reg.id).trim().toUpperCase();
      if (!passId) continue;
      const checkedIn = isPassStatusCheckedIn(reg.status);
      const confirmed = isPassStatusConfirmed(reg.status);
      const normalizedStatus: MergedAdminPassRow['normalizedStatus'] = checkedIn
        ? 'checked_in'
        : confirmed
          ? 'confirmed'
          : 'pending';
      map.set(passId, {
        passId,
        registrationId: reg.id,
        kind: reg.kind || 'VIP Visitor Pass',
        fullName: reg.fullName || '',
        phone: reg.phone || '',
        email: reg.email,
        brandOrHouse: reg.brandOrHouse,
        dishToPresent: reg.dishToPresent,
        guestCount: Math.max(1, Number(reg.guestCount) || 1),
        preferredSlot: reg.preferredSlot,
        notes: reg.notes,
        status: checkedIn ? 'Checked In' : confirmed ? 'Confirmed' : 'Pending',
        normalizedStatus,
        otpRequested: false,
        createdAt: reg.createdAt || new Date(0).toISOString(),
        confirmedAt: reg.confirmedAt,
        hasCloudDoc: false,
        hasCateringDoc: true,
      });
    }

    // 2. Overlay dedicated /exhibitionPasses docs (highest priority for live status, OTP & entries)
    for (const pass of cloudPasses) {
      const passId = (pass.passId || '').trim().toUpperCase();
      if (!passId) continue;
      const existing = map.get(passId);
      const checkedIn =
        isPassStatusCheckedIn(pass.status) ||
        pass.scanStatus === 'verified' ||
        (pass.entries && pass.entries.length > 0);
      const confirmed = !checkedIn && isPassStatusConfirmed(pass.status);
      const normalizedStatus: MergedAdminPassRow['normalizedStatus'] = checkedIn
        ? 'checked_in'
        : confirmed
          ? 'confirmed'
          : existing?.normalizedStatus === 'checked_in'
            ? 'checked_in'
            : existing?.normalizedStatus === 'confirmed'
              ? 'confirmed'
              : 'pending';

      const displayStatus: MergedAdminPassRow['status'] =
        normalizedStatus === 'checked_in'
          ? 'Checked In'
          : normalizedStatus === 'confirmed'
            ? 'Confirmed'
            : 'Pending';

      map.set(passId, {
        passId,
        registrationId: pass.registrationId || existing?.registrationId,
        kind: pass.visitorType || existing?.kind || 'VIP Visitor Pass',
        fullName: pass.fullName || existing?.fullName || 'Guest',
        phone: pass.phone || existing?.phone || '',
        email: pass.email || existing?.email,
        city: pass.city || existing?.city,
        brandOrHouse: existing?.brandOrHouse,
        dishToPresent: existing?.dishToPresent,
        guestCount: Math.max(1, Number(pass.guestCount || existing?.guestCount) || 1),
        preferredSlot: pass.preferredSlot || existing?.preferredSlot,
        notes: pass.notes || existing?.notes,
        status: displayStatus,
        normalizedStatus,
        otpRequested: !checkedIn && isPassOtpActive(pass),
        entryMode: pass.entryMode,
        ticketPriceInr: pass.ticketPriceInr,
        createdAt: pass.createdAtIso || existing?.createdAt || new Date(0).toISOString(),
        confirmedAt: pass.confirmedAt || existing?.confirmedAt,
        hasCloudDoc: true,
        hasCateringDoc: Boolean(existing?.hasCateringDoc),
      });
    }

    return Array.from(map.values()).sort((a, b) => {
      const aTime = Date.parse(a.createdAt || '') || 0;
      const bTime = Date.parse(b.createdAt || '') || 0;
      if (bTime !== aTime) return bTime - aTime;
      return b.passId.localeCompare(a.passId);
    });
  }, [cloudPasses, exhibitionRegistrations]);

  const pendingRegistrations = mergedPasses.filter(
    (r) => r.normalizedStatus === 'pending'
  ).length;
  const confirmedRegistrations = mergedPasses.filter(
    (r) => r.normalizedStatus === 'confirmed'
  ).length;
  const checkedInRegistrations = mergedPasses.filter(
    (r) => r.normalizedStatus === 'checked_in'
  ).length;

  const filteredMergedPasses = useMemo(() => {
    if (passFilter === 'all') return mergedPasses;
    return mergedPasses.filter((r) => r.normalizedStatus === passFilter);
  }, [mergedPasses, passFilter]);

  const handleConfirmMergedPass = useCallback(
    async (row: MergedAdminPassRow) => {
      const nowIso = new Date().toISOString();
      setBusyPassId(row.passId);
      try {
        if (row.hasCloudDoc) {
          setCloudPasses((prev) =>
            prev.map((p) =>
              p.passId.toUpperCase() === row.passId
                ? { ...p, status: 'confirmed', confirmedAt: p.confirmedAt || nowIso, updatedAtIso: nowIso }
                : p
            )
          );
          await updateExhibitionPassStatusAdmin({
            passId: row.passId,
            status: 'Confirmed',
            confirmedAtIso: nowIso,
          });
        }
        if (row.hasCateringDoc && row.registrationId) {
          updateExhibitionRegistrationStatus(row.registrationId, 'Confirmed');
        } else {
          showToast(`Marked pass ${row.passId} as Confirmed`);
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to confirm pass in Firestore.';
        showToast(msg);
      } finally {
        setBusyPassId(null);
      }
    },
    [showToast, updateExhibitionRegistrationStatus]
  );

  const handleDeleteMergedPass = useCallback(
    async (row: MergedAdminPassRow) => {
      setBusyPassId(row.passId);
      try {
        if (row.hasCloudDoc) {
          await deleteExhibitionPassAdmin(row.passId);
          setCloudPasses((prev) =>
            prev.filter((p) => p.passId.toUpperCase() !== row.passId)
          );
        }
        if (row.hasCateringDoc && row.registrationId) {
          deleteExhibitionRegistration(row.registrationId);
        } else {
          showToast(`Deleted pass ${row.passId}`);
        }
        setConfirmDeletePassId(null);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to delete pass from Firestore.';
        showToast(msg);
      } finally {
        setBusyPassId(null);
      }
    },
    [deleteExhibitionRegistration, showToast]
  );

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Header Summary Bar */}
      <section className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div>
          <p className="font-label text-label-sm uppercase tracking-wider text-light-secondary">
            Luxury Showcase &amp; Collaborative Catering Control
          </p>
          <h2 className="font-headline text-headline-md text-light-on-surface mt-0.5">
            Food Exhibition, Partner Brands, Master Chefs &amp; Event Organisers
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            All changes sync live to the public Food Exhibition &amp; Event Catering Booking pages
            with automatic lossless lightweight WebP image optimization.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openStorefrontSection('food-exhibition')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Preview Food Exhibition</span>
          </button>
          <button
            type="button"
            onClick={() => openStorefrontSection('catering')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-light-primary text-light-primary font-label text-label-md hover:bg-light-primary/5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>Preview Catering Booking</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('bulk-events')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Catering Inquiries ({bulkInquiries.length})</span>
          </button>
        </div>
      </section>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-gutter-md">
        <button
          type="button"
          onClick={() => setTab('presenters')}
          className={`text-left rounded-xl bg-light-surface-container-lowest border p-gutter-lg flex items-center justify-between gap-3 transition-all hover:shadow-sm cursor-pointer ${
            tab === 'presenters'
              ? 'border-light-primary ring-1 ring-light-primary/25'
              : 'border-light-outline-variant/60 hover:border-light-primary/40'
          }`}
        >
          <div className="min-w-0">
            <p className="font-label text-label-sm text-light-on-surface-variant truncate">
              Taste Presenters
            </p>
            <p className="font-mono text-2xl font-bold text-light-primary tabular-nums mt-1">
              {exhibitionPresenters.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-light-primary/10 text-light-primary flex items-center justify-center shrink-0">
            <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('partners')}
          className={`text-left rounded-xl bg-light-surface-container-lowest border p-gutter-lg flex items-center justify-between gap-3 transition-all hover:shadow-sm cursor-pointer ${
            tab === 'partners'
              ? 'border-light-primary ring-1 ring-light-primary/25'
              : 'border-light-outline-variant/60 hover:border-light-primary/40'
          }`}
        >
          <div className="min-w-0">
            <p className="font-label text-label-sm text-light-on-surface-variant truncate">
              Partner Brands
            </p>
            <p className="font-mono text-2xl font-bold text-light-primary tabular-nums mt-1">
              {cateringPartnerBrands.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-warning-container/70 text-on-warning-container flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('chefs')}
          className={`text-left rounded-xl bg-light-surface-container-lowest border p-gutter-lg flex items-center justify-between gap-3 transition-all hover:shadow-sm cursor-pointer ${
            tab === 'chefs'
              ? 'border-light-primary ring-1 ring-light-primary/25'
              : 'border-light-outline-variant/60 hover:border-light-primary/40'
          }`}
        >
          <div className="min-w-0">
            <p className="font-label text-label-sm text-light-on-surface-variant truncate">
              Master Chefs
            </p>
            <p className="font-mono text-2xl font-bold text-light-primary tabular-nums mt-1">
              {masterChefs.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-light-secondary-container/75 text-light-on-secondary-container flex items-center justify-center shrink-0">
            <ChefHat className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('organisers')}
          className={`text-left rounded-xl bg-light-surface-container-lowest border p-gutter-lg flex items-center justify-between gap-3 transition-all hover:shadow-sm cursor-pointer ${
            tab === 'organisers'
              ? 'border-light-primary ring-1 ring-light-primary/25'
              : 'border-light-outline-variant/60 hover:border-light-primary/40'
          }`}
        >
          <div className="min-w-0">
            <p className="font-label text-label-sm text-light-on-surface-variant truncate">
              Event Organisers
            </p>
            <p className="font-mono text-2xl font-bold text-light-primary tabular-nums mt-1">
              {eventOrganisers.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-info-container/80 text-on-info-container flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('registrations')}
          className={`text-left rounded-xl bg-light-surface-container-lowest border p-gutter-lg flex items-center justify-between gap-3 transition-all hover:shadow-sm cursor-pointer col-span-2 lg:col-span-1 ${
            tab === 'registrations'
              ? 'border-light-secondary ring-1 ring-light-secondary/25'
              : 'border-light-outline-variant/60 hover:border-light-secondary/45'
          }`}
        >
          <div className="min-w-0">
            <p className="font-label text-label-sm text-light-on-surface-variant truncate">
              VIP &amp; Presenter RSVPs
            </p>
            <p className="font-mono text-2xl font-bold text-light-secondary tabular-nums mt-1">
              {mergedPasses.length}{' '}
              {pendingRegistrations > 0 && (
                <span className="text-xs font-sans font-semibold text-warning">
                  ({pendingRegistrations} pending)
                </span>
              )}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-light-secondary/12 text-light-secondary flex items-center justify-center shrink-0">
            <Ticket className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant/50 self-start">
        {(
          [
            { id: 'overview', label: 'Exhibition & Banner Setup', icon: Sparkles },
            { id: 'gate-scanner', label: 'Gate QR Scanner & Entry Verification', icon: QrCode },
            { id: 'presenters', label: `Taste Presenters (${exhibitionPresenters.length})`, icon: UtensilsCrossed },
            { id: 'partners', label: `Partner Brands & Logos (${cateringPartnerBrands.length})`, icon: Building2 },
            { id: 'chefs', label: `Master Chefs (${masterChefs.length})`, icon: ChefHat },
            { id: 'organisers', label: `Event Organisers (${eventOrganisers.length})`, icon: Users },
            { id: 'registrations', label: `Passes & Applications (${mergedPasses.length})`, icon: Ticket },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-label text-label-md transition-all whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-white/70'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: EXHIBITION CONFIG & HERO IMAGES */}
      {tab === 'overview' && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl flex flex-col gap-gutter-lg"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <div>
              <label className="block font-label text-label-sm mb-1">
                Food Exhibition Edition Title
              </label>
              <input
                type="text"
                value={configDraft.editionTitle}
                onChange={(e) =>
                  setConfigDraft((p) => ({ ...p, editionTitle: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-md"
              />
            </div>
            <div>
              <label className="block font-label text-label-sm mb-1">Venue Name</label>
              <input
                type="text"
                value={configDraft.venueName}
                onChange={(e) => setConfigDraft((p) => ({ ...p, venueName: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-md"
              />
            </div>
            <div>
              <label className="block font-label text-label-sm mb-1">Event Date</label>
              <input
                type="text"
                value={configDraft.eventDate}
                onChange={(e) => setConfigDraft((p) => ({ ...p, eventDate: e.target.value }))}
                placeholder="28 DEC, 2026"
                className="w-full px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-bright font-mono text-body-md"
              />
            </div>
            <div>
              <label className="block font-label text-label-sm mb-1">Event Timings</label>
              <input
                type="text"
                value={configDraft.eventTiming}
                onChange={(e) => setConfigDraft((p) => ({ ...p, eventTiming: e.target.value }))}
                placeholder="05:00 PM – 10:30 PM"
                className="w-full px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-bright font-mono text-body-md"
              />
            </div>
            <div>
              <label className="block font-label text-label-sm mb-1">Entry Policy</label>
              <input
                type="text"
                value={configDraft.entryPolicy}
                onChange={(e) => setConfigDraft((p) => ({ ...p, entryPolicy: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-md"
              />
            </div>
            <div>
              <label className="block font-label text-label-sm mb-1">VIP Pass Capacity Limit</label>
              <input
                type="number"
                min={20}
                max={5000}
                value={configDraft.vipPassLimit}
                onChange={(e) =>
                  setConfigDraft((p) => ({
                    ...p,
                    vipPassLimit: Math.max(20, Number(e.target.value) || 250),
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-bright font-mono text-body-md"
              />
            </div>
          </div>

          <div>
            <label className="block font-label text-label-sm mb-1">Editorial Subtitle</label>
            <textarea
              rows={2}
              value={configDraft.subtitle}
              onChange={(e) => setConfigDraft((p) => ({ ...p, subtitle: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-md"
            />
          </div>

          {/* What's New / Highlights & Free vs Paid Pass Controls */}
          <div className="rounded-xl bg-[#FAF6F0] border border-[#D7C2B9]/80 p-4 flex flex-col gap-4">
            <div>
              <p className="font-label text-label-md text-light-on-surface">
                Pass Pricing &amp; &ldquo;What&apos;s New&rdquo; Highlights
              </p>
              <p className="text-xs text-light-on-surface-variant">
                Controls whether visitors register for a Free / Nisulk QR pass or a Paid ticket pass.
              </p>
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">
                What&apos;s New / Exhibition Highlights
              </label>
              <textarea
                rows={2}
                value={configDraft.whatsNewHighlights ?? ''}
                onChange={(e) =>
                  setConfigDraft((p) => ({ ...p, whatsNewHighlights: e.target.value }))
                }
                placeholder="Live nitrogen gelato theatre, 12+ tasting pavilions, bespoke wedding cake display..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-white text-body-md"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
              <div>
                <label className="block font-label text-label-sm mb-1">Entry Mode</label>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-white border border-light-outline-variant">
                  <button
                    type="button"
                    onClick={() =>
                      setConfigDraft((p) => ({
                        ...p,
                        entryMode: 'free',
                        entryPolicy: 'Free / Nisulk Entry with QR Pass · Prior Registration',
                      }))
                    }
                    className={`py-2 px-2 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                      (configDraft.entryMode ?? 'free') === 'free'
                        ? 'bg-[#1E6B43] text-white'
                        : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                    }`}
                  >
                    Free / Nisulk
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfigDraft((p) => ({
                        ...p,
                        entryMode: 'paid',
                        entryPolicy: `Paid Entry (₹${p.ticketPriceInr ?? 199}/pass) · QR Pass Required`,
                      }))
                    }
                    className={`py-2 px-2 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                      configDraft.entryMode === 'paid'
                        ? 'bg-[#A5374F] text-white'
                        : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                    }`}
                  >
                    Paid Pass
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1">Ticket Price (INR)</label>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  disabled={(configDraft.entryMode ?? 'free') === 'free'}
                  value={configDraft.ticketPriceInr ?? 199}
                  onChange={(e) => {
                    const price = Math.max(0, Number(e.target.value) || 0);
                    setConfigDraft((p) => ({
                      ...p,
                      ticketPriceInr: price,
                      ...(p.entryMode === 'paid'
                        ? { entryPolicy: `Paid Entry (₹${price}/pass) · QR Pass Required` }
                        : {}),
                    }));
                  }}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-white font-mono text-body-md disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1">
                  Payment Instructions (if Paid)
                </label>
                <input
                  type="text"
                  value={configDraft.paymentInstructions ?? ''}
                  onChange={(e) =>
                    setConfigDraft((p) => ({ ...p, paymentInstructions: e.target.value }))
                  }
                  placeholder="Pay at gate via UPI / Cash..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-white text-body-sm"
                />
              </div>
            </div>
          </div>

          {/* Banner Uploads with Lossless Lightweight Optimizer */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            <div className="p-4 rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="font-label text-label-md text-light-on-surface">
                  Food Exhibition Hero Banner
                </p>
                <button
                  type="button"
                  onClick={() => heroUploadRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Upload (Auto-Optimize)</span>
                </button>
              </div>
              {configDraft.heroImage?.trim() ? (
                <img
                  src={configDraft.heroImage}
                  alt="Exhibition Banner Preview"
                  referrerPolicy="no-referrer"
                  className="w-full aspect-[16/9] object-cover rounded-lg border border-light-outline-variant/50"
                />
              ) : null}
              <ImageUrlInputBar
                compact
                placeholder="Or paste banner URL (Cloudinary / R2 / ImageKit)..."
                initialValue={
                  configDraft.heroImage && !configDraft.heroImage.startsWith('data:')
                    ? configDraft.heroImage
                    : ''
                }
                onApply={(url, provider) => {
                  setConfigDraft((p) => ({ ...p, heroImage: url }));
                  showToast(`Exhibition hero URL applied (${provider})`);
                }}
                onError={(msg) => showToast(msg)}
              />
              <input
                ref={heroUploadRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) =>
                  void handleUploadHelper(e.target.files?.[0], 'hero', (url) =>
                    setConfigDraft((p) => ({ ...p, heroImage: url }))
                  )
                }
              />
            </div>

            <div className="p-4 rounded-xl bg-light-surface-container-low border border-light-outline-variant/60 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="font-label text-label-md text-light-on-surface">
                  Catering Booking Hero Banner
                </p>
                <button
                  type="button"
                  onClick={() => cateringHeroUploadRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Upload (Auto-Optimize)</span>
                </button>
              </div>
              {configDraft.cateringHeroImage?.trim() ? (
                <img
                  src={configDraft.cateringHeroImage}
                  alt="Catering Banner Preview"
                  referrerPolicy="no-referrer"
                  className="w-full aspect-[16/9] object-cover rounded-lg border border-light-outline-variant/50"
                />
              ) : null}
              <ImageUrlInputBar
                compact
                placeholder="Or paste catering banner URL (Cloudinary / R2 / ImageKit)..."
                initialValue={
                  configDraft.cateringHeroImage &&
                  !configDraft.cateringHeroImage.startsWith('data:')
                    ? configDraft.cateringHeroImage
                    : ''
                }
                onApply={(url, provider) => {
                  setConfigDraft((p) => ({ ...p, cateringHeroImage: url }));
                  showToast(`Catering hero URL applied (${provider})`);
                }}
                onError={(msg) => showToast(msg)}
              />
              <input
                ref={cateringHeroUploadRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) =>
                  void handleUploadHelper(e.target.files?.[0], 'hero', (url) =>
                    setConfigDraft((p) => ({ ...p, cateringHeroImage: url }))
                  )
                }
              />
            </div>
          </div>

          {/* Section Visibility Toggles */}
          <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-light-outline-variant/50 text-body-sm">
            {(
              [
                ['allowExhibitorApplications', 'Allow Exhibitor Taste Applications'],
                ['showPartnerBrands', 'Show Partner Catering Brands (with Logos)'],
                ['showMasterChefs', 'Show Master Chefs Section'],
                ['showEventOrganisers', 'Show Event Organisers Section'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={configDraft[key]}
                  onChange={(e) =>
                    setConfigDraft((p) => ({ ...p, [key]: e.target.checked }))
                  }
                  className="w-4 h-4 accent-light-primary"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
            >
              Save &amp; Publish Exhibition Config
            </button>
          </div>
        </form>
      )}

      {/* TAB: GATE QR SCANNER & OTP ENTRY VERIFICATION */}
      {tab === 'gate-scanner' && (
        <ExhibitionGateScannerTab
          verifiedBy="Admin Gate Desk"
          outletName={activeOutlet?.name || 'Renukoot Flagship'}
          onNotify={(msg) => showToast(msg)}
          cloudPasses={cloudPasses}
          cloudLoadError={cloudPassesError}
          onPassMutated={handleCloudPassMutated}
        />
      )}

      {/* TAB 2: TASTE PRESENTERS */}
      {tab === 'presenters' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <form
            onSubmit={handleSavePresenter}
            className="lg:col-span-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-md text-light-on-surface">
                {editingPresenter ? 'Edit Taste Presenter' : 'Add Taste Presenter / Pavilion'}
              </h3>
              {editingPresenter && (
                <button
                  type="button"
                  onClick={resetPresenterForm}
                  className="text-xs font-semibold text-light-secondary hover:underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-label-sm mb-1">Pavilion No.</label>
                <input
                  type="text"
                  required
                  value={presPavilion}
                  onChange={(e) => setPresPavilion(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Category</label>
                <select
                  value={presCategory}
                  onChange={(e) => setPresCategory(e.target.value as ExhibitionCategory)}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Presenter Name *</label>
              <input
                type="text"
                required
                value={presName}
                onChange={(e) => setPresName(e.target.value)}
                placeholder="e.g., Shahi Dastarkhwan Kitchens"
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Culinary House / City</label>
              <input
                type="text"
                value={presHouse}
                onChange={(e) => setPresHouse(e.target.value)}
                placeholder="e.g., Royal Partner · Varanasi"
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Signature Tasting Dish *</label>
              <input
                type="text"
                required
                value={presDish}
                onChange={(e) => setPresDish(e.target.value)}
                placeholder="e.g., Saffron Malai Tartlets with Pistachio"
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-label-sm mb-1">Tasting Slot</label>
                <input
                  type="text"
                  value={presSlot}
                  onChange={(e) => setPresSlot(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Dietary Tag</label>
                <input
                  type="text"
                  value={presDietary}
                  onChange={(e) => setPresDietary(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
                />
              </div>
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Tasting Notes</label>
              <textarea
                rows={2}
                value={presNotes}
                onChange={(e) => setPresNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <img
                  src={presImage}
                  alt="Dish preview"
                  referrerPolicy="no-referrer"
                  className="w-16 h-12 rounded-lg object-cover border border-light-outline-variant"
                />
                <button
                  type="button"
                  onClick={() => presFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-xs font-semibold hover:bg-light-surface-container cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Upload Dish Photo (Auto-WebP)</span>
                </button>
                <input
                  ref={presFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) =>
                    void handleUploadHelper(e.target.files?.[0], 'product', setPresImage)
                  }
                />
              </div>
              <ImageUrlInputBar
                compact
                placeholder="Or paste dish photo URL (Cloudinary / R2 / ImageKit)..."
                initialValue={presImage && !presImage.startsWith('data:') ? presImage : ''}
                onApply={(url, provider) => {
                  setPresImage(url);
                  showToast(`Dish photo URL applied (${provider})`);
                }}
                onError={(msg) => showToast(msg)}
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{editingPresenter ? 'Update Presenter' : 'Add Presenter to Exhibition'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 flex flex-col gap-3">
            {exhibitionPresenters.map((p) => (
              <div
                key={p.id}
                className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <img
                  src={p.image}
                  alt={p.signatureDish}
                  className="w-24 h-20 rounded-lg object-cover shrink-0 border border-light-outline-variant/40"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs text-light-secondary">
                    {p.pavilionNo} · {p.category} · {p.votes} votes
                  </p>
                  <p className="font-title text-title-md text-light-on-surface truncate">
                    {p.signatureDish}
                  </p>
                  <p className="text-xs text-light-on-surface-variant">
                    {p.presenterName} — {p.culinaryHouse} · {p.tastingSlot}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => togglePresenterApproved(p.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      p.approved
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-light-surface-container text-light-on-surface-variant'
                    }`}
                  >
                    {p.approved ? 'Live' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePresenterFeatured(p.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      p.featured
                        ? 'bg-warning-container text-on-warning-container'
                        : 'border border-light-outline-variant text-light-on-surface-variant'
                    }`}
                  >
                    {p.featured ? 'Featured' : 'Feature'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPresenter(p);
                      setPresPavilion(p.pavilionNo);
                      setPresName(p.presenterName);
                      setPresHouse(p.culinaryHouse);
                      setPresDish(p.signatureDish);
                      setPresCategory(p.category);
                      setPresSlot(p.tastingSlot);
                      setPresDietary(p.dietaryTag);
                      setPresNotes(p.tastingNotes);
                      setPresImage(p.image);
                    }}
                    className="px-3 py-1.5 rounded-full border border-light-outline-variant text-xs font-semibold text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteExhibitionPresenter(p.id)}
                    aria-label={`Delete ${p.presenterName}`}
                    className="p-1.5 rounded-full text-light-error hover:bg-light-error-container/50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: COLLABORATING PARTNER BRANDS & LOGOS */}
      {tab === 'partners' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <form
            onSubmit={handleSavePartner}
            className="lg:col-span-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-md text-light-on-surface">
                {editingPartner ? 'Edit Partner Brand' : 'Add Collaborating Catering Brand'}
              </h3>
              {editingPartner && (
                <button
                  type="button"
                  onClick={resetPartnerForm}
                  className="text-xs font-semibold text-light-secondary hover:underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Brand / Business Name *</label>
              <input
                type="text"
                required
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="e.g., Shahi Dastarkhwan Royal Caterers"
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-label-sm mb-1">
                  Proprietor / Owner Name *
                </label>
                <input
                  type="text"
                  required
                  value={proprietorName}
                  onChange={(e) => setProprietorName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Partnership Tier</label>
                <select
                  value={partnershipTier}
                  onChange={(e) =>
                    setPartnershipTier(e.target.value as CateringPartnerBrand['partnershipTier'])
                  }
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
                >
                  {PARTNER_TIERS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-label text-label-sm mb-1">City / Region</label>
                <input
                  type="text"
                  value={brandCity}
                  onChange={(e) => setBrandCity(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Years Active</label>
                <input
                  type="number"
                  min={1}
                  value={brandYears}
                  onChange={(e) => setBrandYears(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Monogram</label>
                <input
                  type="text"
                  maxLength={3}
                  value={brandMonogram}
                  onChange={(e) => setBrandMonogram(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright font-mono uppercase text-body-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-label-sm mb-1">Events Served</label>
                <input
                  type="text"
                  value={brandEventsServed}
                  onChange={(e) => setBrandEventsServed(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Crest Accent Color</label>
                <input
                  type="color"
                  value={brandAccent}
                  onChange={(e) => setBrandAccent(e.target.value)}
                  className="w-full h-9 rounded-lg border border-light-outline-variant cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Catering Specialty</label>
              <input
                type="text"
                value={brandSpecialty}
                onChange={(e) => setBrandSpecialty(e.target.value)}
                placeholder="Grand Shaadi Banquets, Multi-Cuisine Live Counters..."
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Brand Tagline</label>
              <textarea
                rows={2}
                value={brandTagline}
                onChange={(e) => setBrandTagline(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            {/* Partner Brand Logo Upload + URL */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <div
                  className="w-14 h-14 rounded-xl border border-light-outline-variant flex items-center justify-center overflow-hidden shrink-0"
                  style={{ backgroundColor: brandLogoUrl ? '#FFFFFF' : brandAccent }}
                >
                  {brandLogoUrl ? (
                    <img
                      src={brandLogoUrl}
                      alt="Brand logo"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <span className="font-display text-lg font-bold text-white">{brandMonogram}</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => partnerLogoRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-xs font-semibold hover:bg-light-surface-container cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Upload Brand Logo</span>
                  </button>
                  {brandLogoUrl && (
                    <button
                      type="button"
                      onClick={() => setBrandLogoUrl(undefined)}
                      className="px-2.5 py-2 text-xs font-semibold text-light-error hover:underline cursor-pointer"
                    >
                      Remove Logo
                    </button>
                  )}
                </div>
                <input
                  ref={partnerLogoRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) =>
                    void handleUploadHelper(e.target.files?.[0], 'logo', (url) =>
                      setBrandLogoUrl(url)
                    )
                  }
                />
              </div>
              <ImageUrlInputBar
                compact
                placeholder="Or paste brand logo URL (Cloudinary / R2 / ImageKit)..."
                initialValue={brandLogoUrl && !brandLogoUrl.startsWith('data:') ? brandLogoUrl : ''}
                onApply={(url, provider) => {
                  setBrandLogoUrl(url);
                  showToast(`Brand logo URL applied (${provider})`);
                }}
                onError={(msg) => showToast(msg)}
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{editingPartner ? 'Update Partner Brand' : 'Add Collaborating Partner'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 flex flex-col gap-3">
            {cateringPartnerBrands.map((b) => (
              <div
                key={b.id}
                className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <div
                  className="w-16 h-16 rounded-xl border border-light-outline-variant/60 flex items-center justify-center overflow-hidden shrink-0"
                  style={{ backgroundColor: b.logoUrl ? '#FFFFFF' : b.accentColor }}
                >
                  {b.logoUrl ? (
                    <img
                      src={b.logoUrl}
                      alt={b.brandName}
                      className="w-full h-full object-contain p-1.5"
                    />
                  ) : (
                    <span className="font-display text-xl font-bold text-white">{b.monogram}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-light-secondary">
                    {b.partnershipTier} · {b.city}
                  </p>
                  <p className="font-title text-title-md text-light-on-surface truncate">
                    {b.brandName}
                  </p>
                  <p className="text-xs text-light-on-surface-variant">
                    Proprietor: {b.proprietorName} · {b.yearsActive} yrs · {b.eventsServed}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleCateringPartnerActive(b.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      b.active
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-light-surface-container text-light-on-surface-variant'
                    }`}
                  >
                    {b.active ? 'Active' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPartner(b);
                      setBrandName(b.brandName);
                      setProprietorName(b.proprietorName);
                      setPartnershipTier(b.partnershipTier);
                      setBrandCity(b.city);
                      setBrandSpecialty(b.specialty);
                      setBrandYears(String(b.yearsActive));
                      setBrandEventsServed(b.eventsServed);
                      setBrandMonogram(b.monogram);
                      setBrandAccent(b.accentColor);
                      setBrandTagline(b.tagline);
                      setBrandLogoUrl(b.logoUrl);
                    }}
                    className="px-3 py-1.5 rounded-full border border-light-outline-variant text-xs font-semibold text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCateringPartnerBrand(b.id)}
                    aria-label={`Delete ${b.brandName}`}
                    className="p-1.5 rounded-full text-light-error hover:bg-light-error-container/50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: MASTER CHEFS */}
      {tab === 'chefs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <form
            onSubmit={handleSaveChef}
            className="lg:col-span-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-md text-light-on-surface">
                {editingChef ? 'Edit Master Chef Profile' : 'Add Master Chef Profile'}
              </h3>
              {editingChef && (
                <button
                  type="button"
                  onClick={resetChefForm}
                  className="text-xs font-semibold text-light-secondary hover:underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block font-label text-label-sm mb-1">Chef Name *</label>
                <input
                  type="text"
                  required
                  value={chefName}
                  onChange={(e) => setChefName(e.target.value)}
                  placeholder="Chef Vikram Singh"
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Exp (Yrs)</label>
                <input
                  type="number"
                  min={1}
                  value={chefExp}
                  onChange={(e) => setChefExp(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
              </div>
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Designation / Title</label>
              <input
                type="text"
                value={chefTitle}
                onChange={(e) => setChefTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Signature Creation</label>
              <input
                type="text"
                value={chefSignature}
                onChange={(e) => setChefSignature(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">
                Exhibition Live Demo Slot
              </label>
              <input
                type="text"
                value={chefDemoSlot}
                onChange={(e) => setChefDemoSlot(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Specialty &amp; Honours</label>
              <input
                type="text"
                value={chefHonours}
                onChange={(e) => setChefHonours(e.target.value)}
                placeholder="Awards, guilds, or milestone menus"
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Short Biography</label>
              <textarea
                rows={2}
                value={chefBio}
                onChange={(e) => setChefBio(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={chefAvailable}
                onChange={(e) => setChefAvailable(e.target.checked)}
                className="w-4 h-4 accent-light-primary"
              />
              <span>Available to Request for Event Catering Bookings</span>
            </label>

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <img
                  src={chefPhoto}
                  alt="Chef portrait preview"
                  referrerPolicy="no-referrer"
                  className="w-12 h-16 rounded-lg object-cover object-top border border-light-outline-variant"
                />
                <button
                  type="button"
                  onClick={() => chefFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-xs font-semibold hover:bg-light-surface-container cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Upload Chef Portrait</span>
                </button>
                <input
                  ref={chefFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) =>
                    void handleUploadHelper(e.target.files?.[0], 'product', setChefPhoto)
                  }
                />
              </div>
              <ImageUrlInputBar
                compact
                placeholder="Or paste chef portrait URL (Cloudinary / R2 / ImageKit)..."
                initialValue={chefPhoto && !chefPhoto.startsWith('data:') ? chefPhoto : ''}
                onApply={(url, provider) => {
                  setChefPhoto(url);
                  showToast(`Chef portrait URL applied (${provider})`);
                }}
                onError={(msg) => showToast(msg)}
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{editingChef ? 'Update Master Chef' : 'Publish Master Chef Profile'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 flex flex-col gap-3">
            {masterChefs.map((c) => (
              <div
                key={c.id}
                className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <img
                  src={c.photoUrl}
                  alt={c.name}
                  className="w-16 h-20 rounded-lg object-cover object-top shrink-0 border border-light-outline-variant/50"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs text-light-secondary">
                    {c.experienceYears}+ Years · {c.availableForCatering ? 'Bookable for Catering' : 'Exhibition Only'}
                  </p>
                  <p className="font-title text-title-md text-light-on-surface truncate">{c.name}</p>
                  <p className="text-xs text-light-on-surface-variant">{c.title}</p>
                  <p className="text-xs text-light-on-surface-variant truncate mt-0.5">
                    Demo: {c.demoSlot}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleMasterChefActive(c.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      c.active
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-light-surface-container text-light-on-surface-variant'
                    }`}
                  >
                    {c.active ? 'Visible' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingChef(c);
                      setChefName(c.name);
                      setChefTitle(c.title);
                      setChefExp(String(c.experienceYears));
                      setChefSpecialty(c.specialty);
                      setChefSignature(c.signatureCreation);
                      setChefDemoSlot(c.demoSlot);
                      setChefHonours(c.honours);
                      setChefBio(c.bio);
                      setChefPhoto(c.photoUrl);
                      setChefAvailable(c.availableForCatering);
                    }}
                    className="px-3 py-1.5 rounded-full border border-light-outline-variant text-xs font-semibold text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteMasterChef(c.id)}
                    aria-label={`Delete ${c.name}`}
                    className="p-1.5 rounded-full text-light-error hover:bg-light-error-container/50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: EVENT ORGANISERS / MANAGEMENT HANDLERS */}
      {tab === 'organisers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <form
            onSubmit={handleSaveOrganiser}
            className="lg:col-span-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-md text-light-on-surface">
                {editingOrg ? 'Edit Event Organiser' : 'Add Event Organiser / Handler'}
              </h3>
              {editingOrg && (
                <button
                  type="button"
                  onClick={resetOrgForm}
                  className="text-xs font-semibold text-light-secondary hover:underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block font-label text-label-sm mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="Rohan Malhotra"
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Events</label>
                <input
                  type="number"
                  min={1}
                  value={orgManaged}
                  onChange={(e) => setOrgManaged(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
              </div>
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Role / Agency Title</label>
              <input
                type="text"
                value={orgTitle}
                onChange={(e) => setOrgTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-label-sm mb-1">Phone</label>
                <input
                  type="tel"
                  value={orgPhone}
                  onChange={(e) => setOrgPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Availability</label>
                <select
                  value={orgStatus}
                  onChange={(e) =>
                    setOrgStatus(e.target.value as EventOrganiserProfile['availabilityStatus'])
                  }
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
                >
                  {AVAILABILITY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Cities Covered</label>
              <input
                type="text"
                value={orgCity}
                onChange={(e) => setOrgCity(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Management Specialty</label>
              <input
                type="text"
                value={orgSpecialty}
                onChange={(e) => setOrgSpecialty(e.target.value)}
                placeholder="Luxury Weddings, Corporate Galas, Exhibition Flow"
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1">Management Highlights</label>
              <textarea
                rows={2}
                value={orgHighlights}
                onChange={(e) => setOrgHighlights(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-bright text-body-sm"
              />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <img
                  src={orgPhoto}
                  alt="Organiser portrait"
                  referrerPolicy="no-referrer"
                  className="w-12 h-16 rounded-lg object-cover object-top border border-light-outline-variant"
                />
                <button
                  type="button"
                  onClick={() => orgFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-xs font-semibold hover:bg-light-surface-container cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Upload Organiser Portrait</span>
                </button>
                <input
                  ref={orgFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) =>
                    void handleUploadHelper(e.target.files?.[0], 'product', setOrgPhoto)
                  }
                />
              </div>
              <ImageUrlInputBar
                compact
                placeholder="Or paste organiser portrait URL (Cloudinary / R2 / ImageKit)..."
                initialValue={orgPhoto && !orgPhoto.startsWith('data:') ? orgPhoto : ''}
                onApply={(url, provider) => {
                  setOrgPhoto(url);
                  showToast(`Organiser portrait URL applied (${provider})`);
                }}
                onError={(msg) => showToast(msg)}
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{editingOrg ? 'Update Organiser' : 'Publish Event Organiser'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 flex flex-col gap-3">
            {eventOrganisers.map((o) => (
              <div
                key={o.id}
                className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <img
                  src={o.photoUrl}
                  alt={o.name}
                  className="w-16 h-20 rounded-lg object-cover object-top shrink-0 border border-light-outline-variant/50"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs text-success">
                    {o.availabilityStatus} · {o.eventsManaged}+ Events Handled
                  </p>
                  <p className="font-title text-title-md text-light-on-surface truncate">{o.name}</p>
                  <p className="text-xs text-light-on-surface-variant">{o.agencyTitle}</p>
                  <p className="text-xs text-light-on-surface-variant truncate mt-0.5">
                    {o.city} · {o.phone}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleEventOrganiserActive(o.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      o.active
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-light-surface-container text-light-on-surface-variant'
                    }`}
                  >
                    {o.active ? 'Visible' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingOrg(o);
                      setOrgName(o.name);
                      setOrgTitle(o.agencyTitle);
                      setOrgSpecialty(o.specialty);
                      setOrgManaged(String(o.eventsManaged));
                      setOrgPhone(o.phone);
                      setOrgCity(o.city);
                      setOrgHighlights(o.highlights);
                      setOrgPhoto(o.photoUrl);
                      setOrgStatus(o.availabilityStatus);
                    }}
                    className="px-3 py-1.5 rounded-full border border-light-outline-variant text-xs font-semibold text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteEventOrganiser(o.id)}
                    aria-label={`Delete ${o.name}`}
                    className="p-1.5 rounded-full text-light-error hover:bg-light-error-container/50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: VIP PASSES & PRESENTER APPLICATIONS */}
      {tab === 'registrations' && (
        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden">
          <div className="p-4 sm:px-gutter-lg border-b border-light-outline-variant/50 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-title text-title-md text-light-on-surface flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-light-primary shrink-0" />
                  <span>Passes &amp; Applications ({filteredMergedPasses.length})</span>
                </h3>
                <p className="text-xs text-light-on-surface-variant mt-0.5">
                  Live-synced with Firestore <code className="font-mono">/exhibitionPasses</code> &amp; catering applications.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRefreshPasses()}
                disabled={refreshingPasses}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-outline-variant bg-light-surface-bright hover:bg-light-surface-container text-xs font-semibold text-light-on-surface transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-light-primary ${refreshingPasses ? 'animate-spin' : ''}`} />
                <span>{refreshingPasses ? 'Refreshing…' : 'Refresh'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${mergedPasses.length})` },
                  { id: 'pending', label: `Pending Confirmation (${pendingRegistrations})` },
                  { id: 'confirmed', label: `Confirmed (${confirmedRegistrations})` },
                  { id: 'checked_in', label: `Checked In (${checkedInRegistrations})` },
                ] as const
              ).map((pill) => {
                const active = passFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setPassFilter(pill.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-light-primary text-light-on-primary shadow-xs'
                        : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {cloudPassesError && (
              <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                <strong>Firestore Sync Notice:</strong> {cloudPassesError}. Verify{' '}
                <code className="font-mono">/exhibitionPasses</code> rules are published in Firebase Console.
              </div>
            )}
          </div>

          {filteredMergedPasses.length === 0 ? (
            <div className="p-10 text-center text-light-on-surface-variant text-body-md">
              {passFilter === 'all'
                ? 'No VIP passes or presenter applications recorded yet.'
                : 'No passes match the selected status filter.'}
            </div>
          ) : (
            <div className="divide-y divide-light-outline-variant/40">
              {filteredMergedPasses.map((row) => {
                const isCheckedIn = row.normalizedStatus === 'checked_in';
                const isConfirmed = row.normalizedStatus === 'confirmed';
                const isBusy = busyPassId === row.passId;
                const isConfirmingDelete = confirmDeletePassId === row.passId;
                const digits = (row.phone || '').replace(/[^\d]/g, '');
                return (
                  <div
                    key={row.passId}
                    className="p-4 sm:p-gutter-lg flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 hover:bg-light-surface-bright transition-colors"
                  >
                    <div className="min-w-0 flex-1 flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-light-primary">
                          {row.passId}
                        </span>
                        <span className="text-xs font-semibold text-light-secondary">
                          · {row.kind}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            isCheckedIn
                              ? 'text-sky-700'
                              : isConfirmed
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                          }`}
                        >
                          · {row.status}
                        </span>
                        {row.otpRequested && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10.5px] font-bold">
                            OTP Requested
                          </span>
                        )}
                        {row.entryMode === 'paid' && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-[10.5px] font-semibold">
                            Paid ₹{row.ticketPriceInr ?? 0}
                          </span>
                        )}
                        <OrderDateTimeBadge value={row.createdAt} recordId={row.passId} />
                      </div>
                      <p className="font-title text-title-md text-light-on-surface break-words">
                        {row.fullName}{' '}
                        <span className="font-mono text-xs font-normal text-light-on-surface-variant">
                          ({row.phone}
                          {row.city ? ` · ${row.city}` : ''} · {row.guestCount} guest
                          {row.guestCount === 1 ? '' : 's'}
                          {row.preferredSlot ? ` · ${row.preferredSlot}` : ''})
                        </span>
                      </p>
                      {row.email && (
                        <p className="text-xs text-light-on-surface-variant break-words">
                          Email: {row.email}
                        </p>
                      )}
                      {row.brandOrHouse && (
                        <p className="text-xs text-light-primary font-medium break-words">
                          House: {row.brandOrHouse} — Dish: {row.dishToPresent}
                        </p>
                      )}
                      {row.notes && (
                        <p className="text-xs text-light-on-surface-variant break-words">{row.notes}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 min-w-0 md:shrink-0">
                      {isCheckedIn ? (
                        <span
                          className="bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap"
                          title="Visitor pass is already confirmed and checked in at the gate"
                        >
                          <ShieldCheck className="w-4 h-4 shrink-0 text-sky-600" />
                          Confirmed · Checked In
                        </span>
                      ) : isConfirmed ? (
                        <span
                          className="bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs font-semibold px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5 whitespace-nowrap"
                          title={
                            row.confirmedAt
                              ? `Confirmed on ${new Date(row.confirmedAt).toLocaleString('en-IN')}`
                              : 'Pass confirmed'
                          }
                        >
                          <BadgeCheck className="w-4 h-4 shrink-0 text-emerald-600" />
                          Confirmed
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConfirmMergedPass(row)}
                          className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold px-3.5 py-1.5 rounded-full shadow-sm inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap disabled:opacity-60"
                        >
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          {isBusy ? 'Confirming…' : 'Mark Confirmed'}
                        </button>
                      )}
                      {digits.length >= 10 && (
                        <a
                          href={`https://wa.me/${digits.length === 10 ? `91${digits}` : digits}?text=${encodeURIComponent(
                            `Hello ${row.fullName}! Your ${row.kind} (${row.passId}) for ${foodExhibitionConfig.editionTitle} on ${foodExhibitionConfig.eventDate} is ${row.status}. Venue: ${foodExhibitionConfig.venueName}.`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-1.5 rounded-full bg-success text-on-success text-xs font-semibold hover:opacity-95 whitespace-nowrap"
                        >
                          WhatsApp Pass
                        </a>
                      )}
                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-1">
                          <span className="text-[11px] font-semibold text-rose-800 whitespace-nowrap">
                            Delete?
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteMergedPass(row)}
                            className="px-2 py-0.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                          >
                            {isBusy ? '…' : 'Yes'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeletePassId(null)}
                            className="px-2 py-0.5 rounded-full bg-white text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeletePassId(row.passId)}
                          aria-label={`Delete ${row.passId}`}
                          className="p-1.5 rounded-full text-light-error hover:bg-light-error-container/50 cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
