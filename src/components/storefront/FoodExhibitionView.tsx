import React, { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  ChefHat,
  Clock,
  Heart,
  MapPin,
  Search,
  Sparkles,
  Ticket,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  CateringPartnerBrand,
  EventOrganiserProfile,
  ExhibitionCategory,
  ExhibitionPassDoc,
  ExhibitionPresenter,
  ExhibitionRegistration,
  FoodExhibitionConfig,
  MasterChefProfile,
  StoreSettings,
} from '../../types/oms';
import { BulkPrefillState, CustomerProfile, STORE_LOCATION } from '../../types/storefront';
import { auth } from '../../firebase';
import {
  createExhibitionPass,
  encodeExhibitionQrPayload,
  rememberMyPassId,
} from '../../services/exhibitionPassService';
import { ExhibitionQrCode } from '../exhibition/ExhibitionQrCode';
import { OptimizedImage } from '../OptimizedImage';

interface FoodExhibitionViewProps {
  config: FoodExhibitionConfig;
  presenters: ExhibitionPresenter[];
  partnerBrands: CateringPartnerBrand[];
  masterChefs: MasterChefProfile[];
  eventOrganisers: EventOrganiserProfile[];
  registrationsCount: number;
  profile: CustomerProfile;
  settings: StoreSettings;
  onVotePresenter: (id: string) => void;
  onRegisterExhibition: (
    reg: Omit<ExhibitionRegistration, 'id' | 'createdAt' | 'status'>
  ) => ExhibitionRegistration;
  onBookCateringWithPrefill: (prefill: BulkPrefillState) => void;
  onOpenMyPasses?: () => void;
}

const PAVILION_CATEGORIES: Array<'All Pavilions' | ExhibitionCategory> = [
  'All Pavilions',
  'Artisanal Desserts',
  'Royal Indian & Fusion',
  'Gourmet Live Counters',
  'Specialty Brews & Mixology',
];

export function FoodExhibitionView({
  config,
  presenters,
  partnerBrands,
  masterChefs,
  eventOrganisers,
  registrationsCount,
  profile,
  settings,
  onVotePresenter,
  onRegisterExhibition,
  onBookCateringWithPrefill,
  onOpenMyPasses,
}: FoodExhibitionViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All Pavilions' | ExhibitionCategory>(
    'All Pavilions'
  );
  const [query, setQuery] = useState('');
  const [votedIds, setVotedIds] = useState<string[]>([]);
  const [modalMode, setModalMode] = useState<
    'VIP Visitor Pass' | 'Taste Presenter Application' | null
  >(null);

  // Registration modal state
  const [fullName, setFullName] = useState(profile.name || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [email, setEmail] = useState(profile.email || '');
  const [city, setCity] = useState(profile.locality || 'Renukoot');
  const [visitorType, setVisitorType] = useState('VIP Visitor');
  const [guestCount, setGuestCount] = useState('2');
  const [preferredSlot, setPreferredSlot] = useState('06:00 PM – 08:00 PM');
  const [brandOrHouse, setBrandOrHouse] = useState('');
  const [dishToPresent, setDishToPresent] = useState('');
  const [paymentConfirmed, setPaymentConfirmed] = useState(true);
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');
  const [submittingPass, setSubmittingPass] = useState(false);
  const [passSyncWarning, setPassSyncWarning] = useState<string | null>(null);
  const [confirmedReg, setConfirmedReg] = useState<ExhibitionRegistration | null>(null);
  const [confirmedPass, setConfirmedPass] = useState<ExhibitionPassDoc | null>(null);

  const approvedPresenters = useMemo(
    () => presenters.filter((p) => p.approved),
    [presenters]
  );

  const filteredPresenters = useMemo(() => {
    const q = query.trim().toLowerCase();
    return approvedPresenters.filter((p) => {
      if (selectedCategory !== 'All Pavilions' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.presenterName.toLowerCase().includes(q) ||
        p.signatureDish.toLowerCase().includes(q) ||
        p.culinaryHouse.toLowerCase().includes(q) ||
        p.pavilionNo.toLowerCase().includes(q)
      );
    });
  }, [approvedPresenters, selectedCategory, query]);

  const activePartners = useMemo(
    () => partnerBrands.filter((b) => b.active),
    [partnerBrands]
  );
  const activeChefs = useMemo(() => masterChefs.filter((c) => c.active), [masterChefs]);
  const activeOrganisers = useMemo(
    () => eventOrganisers.filter((o) => o.active),
    [eventOrganisers]
  );

  const remainingPasses = Math.max(0, config.vipPassLimit - registrationsCount);
  const whatsappDigits = (
    settings.theme.footerWhatsappNumber || STORE_LOCATION.phone
  ).replace(/[^\d]/g, '');

  const isPaidEntry = config.entryMode === 'paid' && Number(config.ticketPriceInr || 0) > 0;
  const ticketPrice = isPaidEntry ? Math.max(0, Number(config.ticketPriceInr) || 0) : 0;

  const openModal = (
    mode: 'VIP Visitor Pass' | 'Taste Presenter Application',
    slotPrefill?: string
  ) => {
    setConfirmedReg(null);
    setConfirmedPass(null);
    setPassSyncWarning(null);
    setFullName((prev) => prev || profile.name || '');
    setPhone((prev) => prev || profile.phone || '');
    setEmail((prev) => prev || profile.email || '');
    setCity((prev) => prev || profile.locality || 'Renukoot');
    setPaymentConfirmed(!isPaidEntry);
    if (slotPrefill) setPreferredSlot(slotPrefill);
    setModalMode(mode);
  };

  const handleVote = (id: string) => {
    if (votedIds.includes(id)) return;
    setVotedIds((prev) => [...prev, id]);
    onVotePresenter(id);
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalMode || !fullName.trim() || !phone.trim() || submittingPass) return;

    const safeGuestCount = Math.max(1, Math.min(20, Number(guestCount) || 2));
    setSubmittingPass(true);
    setPassSyncWarning(null);

    let createdPass: ExhibitionPassDoc | null = null;
    try {
      createdPass = await createExhibitionPass({
        editionTitle: config.editionTitle,
        venueName: config.venueName,
        eventDate: config.eventDate,
        eventTiming: config.eventTiming,
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        city: city.trim() || 'Renukoot',
        guestCount: safeGuestCount,
        visitorType: modalMode === 'Taste Presenter Application' ? 'Industry Partner' : visitorType,
        preferredSlot,
        entryMode: isPaidEntry ? 'paid' : 'free',
        ticketPriceInr: ticketPrice,
        paymentConfirmed: isPaidEntry ? paymentConfirmed : true,
        paymentReference: paymentReference.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setConfirmedPass(createdPass);
    } catch {
      setPassSyncWarning(
        'Pass saved locally for preview. Once Firestore rules for /exhibitionPasses are published, it will sync live across devices for gate OTP verification.'
      );
    } finally {
      const created = onRegisterExhibition({
        kind: modalMode,
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        userId: auth.currentUser?.uid || undefined,
        linkedPassId: createdPass?.passId,
        qrDataUrl: createdPass?.qrDataUrl,
        brandOrHouse:
          modalMode === 'Taste Presenter Application'
            ? brandOrHouse.trim() || 'Independent Culinary Creator'
            : undefined,
        dishToPresent:
          modalMode === 'Taste Presenter Application' ? dishToPresent.trim() : undefined,
        guestCount: safeGuestCount,
        preferredSlot,
        notes: notes.trim() || undefined,
      });
      if (created?.id) rememberMyPassId(created.id);
      if (createdPass?.passId) rememberMyPassId(createdPass.passId);
      setConfirmedReg(created);
      setBrandOrHouse('');
      setDishToPresent('');
      setPaymentReference('');
      setNotes('');
      setSubmittingPass(false);
    }
  };

  return (
    <div className="flex flex-col bg-[#FBF7F0] text-[#1D1B17]">
      {/* 1. LUXURY EXHIBITION MARQUEE HERO */}
      <section className="relative bg-[#17120E] text-white overflow-hidden">
        <div className="absolute inset-0">
          <OptimizedImage
            src={config.heroImage}
            alt={config.editionTitle}
            priority
            className="w-full h-full object-cover opacity-80"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#140E0A] via-[#140E0A]/65 to-[#140E0A]/30"
          />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-14 lg:pt-24 lg:pb-20">
          <div className="max-w-3xl flex flex-col gap-5">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E6B980]">
              One More Scoop Curatorial Showcase · {config.eventDate}
            </p>
            <h1
              className="font-display text-3xl sm:text-5xl lg:text-[54px] font-bold leading-[1.12] tracking-tight text-white"
              style={{ textWrap: 'balance' }}
            >
              {config.editionTitle}
            </h1>
            <p className="text-base sm:text-lg text-white/85 leading-relaxed max-w-2xl">
              {config.subtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => openModal('VIP Visitor Pass')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#E6B980] text-[#1D140E] text-sm font-bold shadow-md hover:bg-[#f0c996] hover:-translate-y-0.5 active:translate-y-0 transition-all whitespace-nowrap cursor-pointer"
              >
                <Ticket className="w-4 h-4 shrink-0" />
                <span>Reserve VIP Tasting Pass</span>
              </button>

              {config.allowExhibitorApplications && (
                <button
                  type="button"
                  onClick={() => openModal('Taste Presenter Application')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-white/35 bg-white/10 backdrop-blur-sm text-white text-sm font-semibold hover:bg-white/20 hover:-translate-y-0.5 active:translate-y-0 transition-all whitespace-nowrap cursor-pointer"
                >
                  <UtensilsCrossed className="w-4 h-4 shrink-0" />
                  <span>Present Your Taste at Exhibition</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onBookCateringWithPrefill({ eventType: 'Wedding / Shaadi' })}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm font-semibold text-[#E6B980] hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Plan Event Catering →</span>
              </button>
            </div>
          </div>
        </div>

        {/* Operational Utility Ribbon */}
        <div className="relative z-10 border-t border-white/15 bg-[#120D0A]/85 backdrop-blur-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="flex items-center gap-2.5 text-white/90">
              <Calendar className="w-4 h-4 text-[#E6B980] shrink-0" />
              <div>
                <p className="text-white/55 uppercase tracking-wider text-[10px]">Exhibition Date</p>
                <p className="font-mono font-semibold tabular-nums">{config.eventDate}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 text-white/90">
              <Clock className="w-4 h-4 text-[#E6B980] shrink-0" />
              <div>
                <p className="text-white/55 uppercase tracking-wider text-[10px]">Tasting Hours</p>
                <p className="font-mono font-semibold tabular-nums">{config.eventTiming}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 text-white/90">
              <MapPin className="w-4 h-4 text-[#E6B980] shrink-0" />
              <div className="min-w-0">
                <p className="text-white/55 uppercase tracking-wider text-[10px]">Grand Pavilion</p>
                <p className="font-semibold truncate">{config.venueName}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 text-white/90">
              <Users className="w-4 h-4 text-[#E6B980] shrink-0" />
              <div>
                <p className="text-white/55 uppercase tracking-wider text-[10px]">
                  {isPaidEntry ? `Paid Pass (₹${ticketPrice})` : 'Free / Nisulk Pass'}
                </p>
                <p className="font-mono font-semibold tabular-nums">
                  {remainingPasses} of {config.vipPassLimit} seats open
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {config.whatsNewHighlights?.trim() && (
        <section className="bg-[#FFF8EE] border-b border-[#D7C2B9]/60 py-5">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 max-w-4xl">
              <Sparkles className="w-4 h-4 text-[#A5374F] shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#A5374F]">
                  What&apos;s New &amp; Highlights
                </p>
                <p className="text-sm text-[#411902] leading-relaxed mt-0.5">
                  {config.whatsNewHighlights}
                </p>
              </div>
            </div>
            {onOpenMyPasses && (
              <button
                type="button"
                onClick={onOpenMyPasses}
                className="px-4 py-2 rounded-full border border-[#411902] text-[#411902] text-xs font-bold hover:bg-[#411902] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                View My QR Passes
              </button>
            )}
          </div>
        </section>
      )}

      {/* 2. MULTI-PRESENTER LIVE TASTE PAVILIONS */}
      <section className="py-16 lg:py-20 border-b border-[#D7C2B9]/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A5374F]">
                01. Live Tasting Pavilions
              </p>
              <h2
                className="font-display text-3xl sm:text-4xl font-bold text-[#1D1B17] mt-1.5"
                style={{ textWrap: 'balance' }}
              >
                Culinary Creators Presenting Together
              </h2>
              <p className="text-sm sm:text-base text-[#52443D] mt-2 leading-relaxed">
                Explore signature dishes crafted live across tasting pavilions — vote for your
                favourite creations or reserve your tasting slot directly.
              </p>
            </div>

            <div className="relative w-full sm:w-72 shrink-0">
              <Search className="w-4 h-4 text-[#85746C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search dish, chef, pavilion..."
                className="w-full pl-10 pr-4 py-2.5 rounded-full border border-[#D7C2B9] bg-white text-sm text-[#1D1B17] focus:outline-none focus:ring-2 focus:ring-[#411902]/40 transition-shadow"
              />
            </div>
          </div>

          {/* Interactive Category Segmented Filter */}
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#F2EAE0] border border-[#D7C2B9]/60 self-start">
            {PAVILION_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#411902] text-white shadow-sm'
                      : 'text-[#52443D] hover:text-[#1D1B17] hover:bg-white/70'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {filteredPresenters.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-[#D7C2B9] rounded-2xl bg-white/60">
              <p className="font-display text-xl text-[#411902]">
                No taste pavilions matched your filter
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All Pavilions');
                  setQuery('');
                }}
                className="mt-3 px-5 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold hover:bg-[#5C2E14] transition-colors cursor-pointer"
              >
                Show All Pavilions
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {filteredPresenters.map((pres) => {
                const hasVoted = votedIds.includes(pres.id);
                return (
                  <article
                    key={pres.id}
                    className="group rounded-2xl bg-white border border-[#D7C2B9]/75 overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
                  >
                    <div>
                      <div className="relative aspect-[4/3] overflow-hidden bg-[#EFE7DD]">
                        <OptimizedImage
                          src={pres.image}
                          alt={pres.signatureDish}
                          fallbackTitle={pres.pavilionNo}
                          fallbackSubtitle={pres.presenterName}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                        />
                      </div>

                      <div className="p-6 flex flex-col gap-2.5">
                        <p className="text-xs font-medium text-[#85746C] tracking-wide">
                          <span className="font-mono font-semibold text-[#A5374F]">
                            {pres.pavilionNo}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span>{pres.category}</span>
                        </p>

                        <h3 className="font-display text-xl font-bold text-[#1D1B17] leading-snug">
                          {pres.signatureDish}
                        </h3>

                        <p className="text-xs font-semibold text-[#411902]">
                          {pres.presenterName}
                          <span className="font-normal text-[#85746C]">
                            {' '}
                            — {pres.culinaryHouse}
                          </span>
                        </p>

                        <p className="text-sm text-[#52443D] leading-relaxed">
                          {pres.tastingNotes}
                        </p>

                        <div className="pt-2 border-t border-[#EFE7DD] flex flex-wrap items-center justify-between gap-2 text-xs text-[#52443D]">
                          <span className="font-mono tabular-nums">{pres.tastingSlot}</span>
                          <span className="text-[#1E6B43] font-semibold">{pres.dietaryTag}</span>
                        </div>
                      </div>
                    </div>

                    <div className="px-6 py-4 bg-[#FAF5EE] border-t border-[#D7C2B9]/55 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => handleVote(pres.id)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                          hasVoted
                            ? 'bg-[#A5374F] text-white'
                            : 'bg-white border border-[#D7C2B9] text-[#411902] hover:border-[#A5374F] hover:text-[#A5374F]'
                        }`}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${hasVoted ? 'fill-white text-white' : ''}`}
                        />
                        <span className="font-mono tabular-nums">{pres.votes}</span>
                        <span>{hasVoted ? 'Loved' : 'Vote Taste'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openModal('VIP Visitor Pass', pres.tastingSlot)}
                        className="px-4 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold hover:bg-[#5C2E14] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Reserve Slot
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 3. COLLABORATING CATERING BRAND PARTNERS (WITH LOGOS) */}
      {config.showPartnerBrands && activePartners.length > 0 && (
        <section className="py-16 lg:py-20 bg-[#F4ECE1] border-b border-[#D7C2B9]/65">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A5374F]">
                  02. Collaborating Catering Houses
                </p>
                <h2
                  className="font-display text-3xl sm:text-4xl font-bold text-[#1D1B17] mt-1.5"
                  style={{ textWrap: 'balance' }}
                >
                  Official Brand Partners &amp; Culinary Allies
                </h2>
                <p className="text-sm sm:text-base text-[#52443D] mt-2 leading-relaxed">
                  Leading regional catering businessmen and luxury hospitality brands partnering
                  with One More Scoop to deliver seamless grand weddings, exhibitions, and royal
                  banquets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onBookCateringWithPrefill({ eventType: 'Wedding / Shaadi' })}
                className="self-start md:self-auto px-5 py-2.5 rounded-full border border-[#411902] text-[#411902] text-xs font-bold hover:bg-[#411902] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                Book Collaborative Catering
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {activePartners.map((partner) => (
                <article
                  key={partner.id}
                  className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-6 sm:p-7 flex flex-col justify-between gap-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex items-start gap-5">
                    {/* Partner Brand Logo Frame */}
                    <div
                      className="w-20 h-20 rounded-2xl border border-[#D7C2B9]/70 shrink-0 overflow-hidden flex items-center justify-center shadow-xs"
                      style={{
                        backgroundColor: partner.logoUrl ? '#FFFFFF' : partner.accentColor,
                      }}
                    >
                      {partner.logoUrl ? (
                        <img
                          src={partner.logoUrl}
                          alt={`${partner.brandName} Logo`}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain p-2"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-white">
                          <span className="font-display text-2xl font-bold tracking-wider leading-none">
                            {partner.monogram}
                          </span>
                          <span className="text-[9px] uppercase tracking-[0.2em] text-[#E6B980] mt-1">
                            Partner
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#85746C]">
                        <span className="font-semibold text-[#A5374F]">
                          {partner.partnershipTier}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{partner.city}</span>
                      </p>
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-[#1D1B17] mt-0.5 leading-snug">
                        {partner.brandName}
                      </h3>
                      <p className="text-xs text-[#52443D] mt-1">
                        Founder / Proprietor:{' '}
                        <strong className="text-[#1D1B17]">{partner.proprietorName}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <p className="text-sm text-[#52443D] leading-relaxed">{partner.tagline}</p>
                    <p className="text-xs text-[#411902] font-medium">
                      Specialises in: <span className="text-[#52443D]">{partner.specialty}</span>
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#EFE7DD] flex flex-wrap items-center justify-between gap-3">
                    <p className="font-mono text-xs text-[#52443D] tabular-nums">
                      {partner.yearsActive} yrs legacy · {partner.eventsServed}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onBookCateringWithPrefill({
                          eventType: 'Wedding / Shaadi',
                          partnerBrand: partner.brandName,
                        })
                      }
                      className="px-4 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold hover:bg-[#5C2E14] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Book with Partner →
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. MASTER CHEFS EDITORIAL PROFILES */}
      {config.showMasterChefs && activeChefs.length > 0 && (
        <section className="py-16 lg:py-20 bg-[#1B1511] text-white border-b border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E6B980]">
                03. Culinary Leadership
              </p>
              <h2
                className="font-display text-3xl sm:text-4xl font-bold text-white mt-1.5"
                style={{ textWrap: 'balance' }}
              >
                Master Chefs &amp; Tasting Curators
              </h2>
              <p className="text-sm sm:text-base text-white/75 mt-2 leading-relaxed">
                Meet the master chefs leading live culinary demonstrations at the exhibition and
                supervising bespoke menus for private weddings and milestone celebrations.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
              {activeChefs.map((chef) => (
                <article
                  key={chef.id}
                  className="rounded-2xl bg-[#241C16] border border-white/12 overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch transition-all duration-200 hover:border-[#E6B980]/55 hover:shadow-xl"
                >
                  <div className="sm:col-span-5 aspect-[3/4] sm:aspect-auto min-h-[260px] bg-[#140F0C]">
                    <OptimizedImage
                      src={chef.photoUrl}
                      alt={chef.name}
                      fallbackTitle={chef.name}
                      fallbackSubtitle={chef.title}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="sm:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-4">
                    <div className="flex flex-col gap-2.5">
                      <p className="text-xs font-mono text-[#E6B980] tabular-nums">
                        {chef.experienceYears}+ Years Mastery · Master Chef
                      </p>
                      <h3 className="font-display text-2xl font-bold text-white leading-tight">
                        {chef.name}
                      </h3>
                      <p className="text-xs font-semibold text-white/80">{chef.title}</p>
                      <p className="text-sm text-white/75 leading-relaxed">{chef.bio}</p>

                      <div className="pt-3 mt-1 border-t border-white/10 flex flex-col gap-1.5 text-xs">
                        <p className="text-white/90">
                          <span className="text-[#E6B980] font-semibold">Signature:</span>{' '}
                          {chef.signatureCreation}
                        </p>
                        <p className="text-white/80">
                          <span className="text-[#E6B980] font-semibold">Live Demo:</span>{' '}
                          {chef.demoSlot}
                        </p>
                        <p className="text-white/70 flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-[#E6B980] shrink-0" />
                          <span>{chef.honours}</span>
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                      <span className="text-xs text-white/65">
                        {chef.availableForCatering
                          ? 'Available for Private Events'
                          : 'Exhibition Keynote Only'}
                      </span>
                      {chef.availableForCatering && (
                        <button
                          type="button"
                          onClick={() =>
                            onBookCateringWithPrefill({
                              eventType: 'Wedding / Shaadi',
                              masterChef: chef.name,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E6B980] text-[#1D140E] text-xs font-bold hover:bg-[#f0c996] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <ChefHat className="w-3.5 h-3.5" />
                          <span>Request Chef</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 5. BEST MANAGEMENT HANDLERS: EVENT ORGANISERS */}
      {config.showEventOrganisers && activeOrganisers.length > 0 && (
        <section className="py-16 lg:py-20 bg-[#FBF7F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A5374F]">
                04. Best Management Handlers
              </p>
              <h2
                className="font-display text-3xl sm:text-4xl font-bold text-[#1D1B17] mt-1.5"
                style={{ textWrap: 'balance' }}
              >
                Dedicated Event Organisers &amp; Operations Leads
              </h2>
              <p className="text-sm sm:text-base text-[#52443D] mt-2 leading-relaxed">
                From minute-by-minute wedding hospitality to zero-queue banquet flow, our lead event
                organisers handle every operational detail seamlessly.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
              {activeOrganisers.map((org) => (
                <article
                  key={org.id}
                  className="rounded-2xl bg-white border border-[#D7C2B9]/80 overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="sm:col-span-5 aspect-[3/4] sm:aspect-auto min-h-[240px] bg-[#EFE7DD]">
                    <OptimizedImage
                      src={org.photoUrl}
                      alt={org.name}
                      fallbackTitle={org.name}
                      fallbackSubtitle={org.agencyTitle}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="sm:col-span-7 p-6 flex flex-col justify-between gap-4">
                    <div className="flex flex-col gap-2">
                      <p className="text-xs font-medium text-[#85746C]">
                        <span className="font-semibold text-[#1E6B43]">
                          {org.availabilityStatus}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono tabular-nums">
                          {org.eventsManaged}+ Events Handled
                        </span>
                      </p>
                      <h3 className="font-display text-2xl font-bold text-[#1D1B17] leading-tight">
                        {org.name}
                      </h3>
                      <p className="text-xs font-semibold text-[#411902]">{org.agencyTitle}</p>
                      <p className="text-xs text-[#85746C]">{org.city}</p>
                      <p className="text-sm text-[#52443D] leading-relaxed mt-1">
                        {org.highlights}
                      </p>
                      <p className="text-xs text-[#411902] pt-1">
                        <strong>Core Focus:</strong>{' '}
                        <span className="text-[#52443D]">{org.specialty}</span>
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#EFE7DD] flex flex-wrap items-center justify-between gap-3">
                      <span className="font-mono text-xs text-[#52443D] tabular-nums">
                        {org.phone}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onBookCateringWithPrefill({
                            eventType: 'Wedding / Shaadi',
                            eventOrganiser: org.name,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold hover:bg-[#5C2E14] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Assign Organiser</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* REGISTRATION / EXHIBITOR APPLICATION MODAL */}
      {modalMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={modalMode}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#D7C2B9] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 bg-[#1B1511] text-white flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#E6B980]">
                  {config.editionTitle}
                </p>
                <h3 className="font-display text-xl font-bold">{modalMode}</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label="Close registration dialog"
                className="p-2 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {confirmedReg ? (
              <div className="p-6 flex flex-col items-center text-center gap-4 overflow-y-auto">
                <div className="w-12 h-12 rounded-full bg-[#D3F4E0] text-[#1E6B43] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <p className="font-mono text-xs font-bold text-[#A5374F]">
                    Pass ID: {confirmedPass?.passId || confirmedReg.id}
                  </p>
                  <h4 className="font-display text-2xl font-bold text-[#1D1B17] mt-1">
                    Pass &amp; QR Generated!
                  </h4>
                  <p className="text-xs sm:text-sm text-[#52443D] mt-1.5 leading-relaxed">
                    Show this QR code at the gate. When scanned by our team, a live{' '}
                    <strong>6-digit OTP</strong> appears below your QR inside{' '}
                    <strong>My Account → My Exhibition Passes</strong>.
                  </p>
                </div>

                {(() => {
                  const qrPassId = confirmedPass?.passId || confirmedReg.linkedPassId || confirmedReg.id;
                  const qrName = confirmedPass?.fullName || confirmedReg.fullName;
                  const qrPhone = confirmedPass?.phone || confirmedReg.phone;
                  const qrGuests = confirmedPass?.guestCount || confirmedReg.guestCount;
                  const qrImg = confirmedPass?.qrDataUrl || confirmedReg.qrDataUrl;
                  return (
                    <div className="rounded-2xl bg-[#FAF6F0] border border-[#D7C2B9] p-4 flex flex-col items-center gap-2.5">
                      <ExhibitionQrCode
                        value={encodeExhibitionQrPayload({
                          passId: qrPassId,
                          fullName: qrName,
                          phone: qrPhone,
                          guestCount: qrGuests,
                        })}
                        qrDataUrl={qrImg}
                        size={172}
                        alt={`QR Pass ${qrPassId}`}
                      />
                      <p className="font-mono text-sm font-bold text-[#411902] tracking-wider">
                        {qrPassId}
                      </p>
                      <p className="text-xs text-[#52443D]">
                        {qrName} · {qrGuests} guest(s) ·{' '}
                        {confirmedPass?.entryMode === 'paid'
                          ? `Paid ₹${confirmedPass.ticketPriceInr}`
                          : 'Free / Nisulk'}
                      </p>
                    </div>
                  );
                })()}

                {passSyncWarning && (
                  <p className="text-[11px] text-[#92400E] bg-[#FFF8E1] border border-[#FFE082] rounded-xl px-3 py-2">
                    {passSyncWarning}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  {onOpenMyPasses && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalMode(null);
                        onOpenMyPasses();
                      }}
                      className="px-5 py-2.5 rounded-full bg-[#411902] text-white text-xs font-semibold hover:bg-[#5C2E14] transition-colors cursor-pointer"
                    >
                      View in My Profile
                    </button>
                  )}
                  {whatsappDigits && (
                    <a
                      href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
                        `Hello One More Scoop! Confirming my ${confirmedReg.kind} (${confirmedPass?.passId || confirmedReg.id}) for ${config.editionTitle}. Name: ${confirmedReg.fullName}, Guests: ${confirmedReg.guestCount}.`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-5 py-2.5 rounded-full bg-[#1E6B43] text-white text-xs font-semibold hover:opacity-95 transition-opacity"
                    >
                      Confirm on WhatsApp
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="px-5 py-2.5 rounded-full border border-[#D7C2B9] text-[#411902] text-xs font-semibold hover:bg-[#F9F3EB] transition-colors cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmitModal(e)}
                className="p-6 flex flex-col gap-4 overflow-y-auto"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#411902] mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your name"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-[14px] sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#411902] mb-1">
                      Mobile / WhatsApp *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] font-mono text-[14px] sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#411902] mb-1">
                      Email (Optional)
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-[14px] sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#411902] mb-1">
                      {modalMode === 'Taste Presenter Application'
                        ? 'Team Members at Pavilion'
                        : 'Number of Tasting Passes'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={guestCount}
                      onChange={(e) => setGuestCount(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] font-mono text-[14px] sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#411902] mb-1">
                      City / Area
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Renukoot"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-[14px] sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#411902] mb-1">
                      Visitor Type
                    </label>
                    <select
                      value={visitorType}
                      onChange={(e) => setVisitorType(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-[14px] sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                    >
                      <option value="VIP Visitor">VIP Visitor</option>
                      <option value="Family & Friends">Family &amp; Friends</option>
                      <option value="Food Blogger / Press">Food Blogger / Press</option>
                      <option value="Culinary Student">Culinary Student</option>
                      <option value="Industry Partner">Industry Partner</option>
                    </select>
                  </div>
                </div>

                {isPaidEntry && (
                  <div className="rounded-xl bg-[#FFF8EE] border border-[#E6B980] p-3.5 flex flex-col gap-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#411902]">
                        Paid Entry Pass · ₹{ticketPrice} / pass
                      </span>
                      <span className="font-mono font-bold text-[#A5374F]">
                        Est. ₹{ticketPrice * Math.max(1, Number(guestCount) || 1)}
                      </span>
                    </div>
                    {config.paymentInstructions && (
                      <p className="text-[#52443D] leading-relaxed">{config.paymentInstructions}</p>
                    )}
                    <input
                      type="text"
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="UPI Transaction Ref (optional, or pay at gate)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white font-mono text-[14px] sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                    />
                    <label className="inline-flex items-center gap-2 font-medium text-[#411902] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={paymentConfirmed}
                        onChange={(e) => setPaymentConfirmed(e.target.checked)}
                        className="w-4 h-4 accent-[#1E6B43]"
                      />
                      <span>I confirm I have paid / will pay ₹{ticketPrice * Math.max(1, Number(guestCount) || 1)} at gate</span>
                    </label>
                  </div>
                )}

                {modalMode === 'Taste Presenter Application' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-[#411902] mb-1">
                        Brand / Kitchen / Culinary House Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={brandOrHouse}
                        onChange={(e) => setBrandOrHouse(e.target.value)}
                        placeholder="e.g., Royal Spice Kitchens / Chef Aarav"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-[14px] sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#411902] mb-1">
                        Signature Dish You Will Present *
                      </label>
                      <input
                        type="text"
                        required
                        value={dishToPresent}
                        onChange={(e) => setDishToPresent(e.target.value)}
                        placeholder="e.g., Saffron Malai Tartlets / Live Wood-Fired Bruschetta"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-[14px] sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#411902] mb-1">
                    Preferred Tasting Time Slot
                  </label>
                  <select
                    value={preferredSlot}
                    onChange={(e) => setPreferredSlot(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-[14px] sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                  >
                    <option value="05:00 PM – 06:30 PM">05:00 PM – 06:30 PM (Opening Preview)</option>
                    <option value="06:00 PM – 08:00 PM">06:00 PM – 08:00 PM (Prime Tasting)</option>
                    <option value="08:00 PM – 10:00 PM">08:00 PM – 10:00 PM (Evening Gala)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#411902] mb-1">
                    Special Notes / Catering Inquiry (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Any dietary preferences, pavilion setup needs, or upcoming event dates..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] text-[14px] sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/40"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EFE7DD]">
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="px-4 py-2.5 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#52443D] hover:bg-[#F9F3EB] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingPass}
                    className="px-6 py-2.5 rounded-full bg-[#411902] text-white text-xs font-bold hover:bg-[#5C2E14] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {submittingPass
                      ? 'Generating QR Pass...'
                      : modalMode === 'Taste Presenter Application'
                        ? 'Submit Presenter Application'
                        : isPaidEntry
                          ? `Generate QR Pass (₹${ticketPrice * Math.max(1, Number(guestCount) || 1)})`
                          : 'Generate Free QR Pass'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
