import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Gift,
  PartyPopper,
  Percent,
  Sparkles,
  Tag,
} from 'lucide-react';
import {
  BulkInquiry,
  BulkPackage,
  Campaign,
  CateringPricingConfig,
  StoreSettings,
} from '../../types/oms';
import { BulkPrefillState, CustomerProfile } from '../../types/storefront';
import {
  calculateLoyaltyDiscountRupees,
  computeRedemptionAllowance,
  resolveLoyaltyRules,
} from '../../utils/loyaltyRules';

interface OffersViewProps {
  campaigns: Campaign[];
  bulkPackages: BulkPackage[];
  cateringPricing?: CateringPricingConfig;
  profile: CustomerProfile;
  livePoints?: number;
  settings?: Partial<StoreSettings>;
  loyaltyPointsPer100?: number;
  prefill?: BulkPrefillState | null;
  onApplyPromoAndOpenCart: (code: string) => void;
  onBrowseMenu?: () => void;
  onOpenAccount: () => void;
  onSubmitBulkInquiry: (
    inquiry: Omit<BulkInquiry, 'id' | 'createdAt' | 'status'>
  ) => string;
}

const EVENT_TYPES = [
  'Birthday Party',
  'Wedding / Reception',
  'Corporate & Office',
  'Anniversary Celebration',
  'School / Carnival Fest',
];

const BULK_GUEST_TIERS = [
  {
    label: '25–50 Guests',
    discountPct: 15,
    baseEstimate: 4499,
    balloonNote: '25 Complimentary One More Scoop Printed Balloons + Chilled Cooler Bag',
  },
  {
    label: '50–100 Guests',
    discountPct: 18,
    baseEstimate: 8999,
    balloonNote: '50 Printed Logo Balloons + Welcome Ribbon Signage Included',
  },
  {
    label: '100–150 Guests',
    discountPct: 20,
    baseEstimate: 14999,
    balloonNote: 'Branded Logo Balloon Pillars + Insulated Gelato Holding Boxes',
  },
  {
    label: '150+ Guests',
    discountPct: 25,
    baseEstimate: 21500,
    balloonNote: 'Full Logo Balloon Arch + Illuminated Gelato Cart Canopy + 2 Scoopers',
  },
];

const MENU_MIX_OPTIONS = [
  'Ice Cream Tubs',
  'Hot Pasta Bowls',
  'Cold Coffee Bottles',
  'Celebration Cakes',
  'Waffles & Brownies',
  'Logo Balloon Setup',
];

function mapGuestTierToOption(raw?: string): string {
  if (!raw) return BULK_GUEST_TIERS[1].label;
  const nums = raw.match(/\d+/g);
  const firstNum = nums ? Number(nums[0]) : 60;
  if (firstNum >= 150) return BULK_GUEST_TIERS[3].label;
  if (firstNum >= 100) return BULK_GUEST_TIERS[2].label;
  if (firstNum >= 50) return BULK_GUEST_TIERS[1].label;
  return BULK_GUEST_TIERS[0].label;
}

export function OffersView({
  campaigns,
  bulkPackages,
  cateringPricing,
  profile,
  livePoints,
  settings,
  loyaltyPointsPer100 = 10,
  prefill,
  onApplyPromoAndOpenCart,
  onBrowseMenu,
  onOpenAccount,
  onSubmitBulkInquiry,
}: OffersViewProps) {
  const formRef = useRef<HTMLDivElement | null>(null);

  const activeCampaigns = useMemo(
    () => campaigns.filter((c) => c.status === 'Active'),
    [campaigns]
  );
  const activePackages = useMemo(
    () => bulkPackages.filter((p) => p.active),
    [bulkPackages]
  );
  const eventTypeOptions = useMemo(() => {
    const activeLabels = cateringPricing?.occasions
      ?.filter((o) => o.active)
      .map((o) => o.label)
      .filter(Boolean);
    return activeLabels && activeLabels.length > 0 ? activeLabels : EVENT_TYPES;
  }, [cateringPricing?.occasions]);

  const [eventType, setEventType] = useState(eventTypeOptions[0]);
  const [guestTier, setGuestTier] = useState(BULK_GUEST_TIERS[1].label);
  const [menuMix, setMenuMix] = useState<string[]>([
    'Ice Cream Tubs',
    'Celebration Cakes',
    'Logo Balloon Setup',
  ]);
  const [eventDate, setEventDate] = useState('2026-12-28');
  const [venue, setVenue] = useState('');
  const [contactName, setContactName] = useState(profile.name || '');
  const [contactPhone, setContactPhone] = useState(profile.phone || '');
  const [notes, setNotes] = useState('');
  const [selectedPkgTitle, setSelectedPkgTitle] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<{
    id: string;
    quote: number;
    tier: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.eventType) {
      setEventType(
        EVENT_TYPES.find((t) =>
          t.toLowerCase().includes(prefill.eventType!.split(' ')[0].toLowerCase())
        ) ?? prefill.eventType
      );
    }
    if (prefill.guestTier) {
      setGuestTier(mapGuestTierToOption(prefill.guestTier));
    }
    if (prefill.packageTitle) {
      setSelectedPkgTitle(prefill.packageTitle);
      setNotes(`Interested in setup inspired by "${prefill.packageTitle}"`);
    }
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  }, [prefill]);

  useEffect(() => {
    if (profile.name && !contactName) setContactName(profile.name);
    if (profile.phone && !contactPhone) setContactPhone(profile.phone);
  }, [profile.name, profile.phone, contactName, contactPhone]);

  const activeTierConfig =
    BULK_GUEST_TIERS.find((t) => t.label === guestTier) ?? BULK_GUEST_TIERS[1];

  const estimatedQuote = useMemo(() => {
    const mixExtras = Math.max(0, menuMix.length - 2) * 1450;
    return activeTierConfig.baseEstimate + mixExtras;
  }, [activeTierConfig, menuMix]);

  const handleSelectPackage = (pkg: BulkPackage) => {
    setSelectedPkgTitle(pkg.title);
    const titleLower = pkg.title.toLowerCase();
    if (titleLower.includes('office') || titleLower.includes('pasta')) {
      setEventType('Corporate & Office');
      setGuestTier('50–100 Guests');
      setMenuMix(['Hot Pasta Bowls', 'Cold Coffee Bottles', 'Waffles & Brownies']);
    } else if (titleLower.includes('cart') || titleLower.includes('grand')) {
      setEventType('Wedding / Reception');
      setGuestTier('150+ Guests');
      setMenuMix(['Ice Cream Tubs', 'Waffles & Brownies', 'Logo Balloon Setup']);
    } else {
      setEventType('Birthday Party');
      setGuestTier('25–50 Guests');
      setMenuMix(['Ice Cream Tubs', 'Celebration Cakes', 'Logo Balloon Setup']);
    }
    setNotes(`Selected Package: ${pkg.title} (Starting ₹${pkg.startingPrice.toLocaleString('en-IN')})`);
    setSubmittedRef(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const toggleMix = (item: string) => {
    setMenuMix((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleSubmitBulk = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!contactName.trim() || !contactPhone.trim() || !venue.trim()) {
      setFormError('Please fill in your name, phone number, and event venue.');
      return;
    }
    const generatedRef = `BLK-${Math.floor(1000 + Math.random() * 9000)}`;
    onSubmitBulkInquiry({
      contactName: contactName.trim(),
      contactPhone: contactPhone.trim(),
      customerEmail: profile.email || undefined,
      eventType,
      guestTier,
      eventDate,
      venue: venue.trim(),
      menuMix: menuMix.length > 0 ? menuMix : ['Ice Cream Tubs'],
      notes: notes.trim() || `Selected ${activeTierConfig.discountPct}% Tier Bulk Request (${generatedRef})`,
      estimatedQuote,
    });
    setSubmittedRef({
      id: generatedRef,
      quote: estimatedQuote,
      tier: guestTier,
    });
    setVenue('');
  };

  const loyaltyRules = resolveLoyaltyRules({
    ...settings,
    loyaltyPointsPer100: settings?.loyaltyPointsPer100 ?? loyaltyPointsPer100,
  });
  const walletPoints = Math.max(0, livePoints ?? profile.scoopPoints);
  const walletAllowance = computeRedemptionAllowance(
    walletPoints,
    100000,
    loyaltyRules
  );
  const redeemableValue = calculateLoyaltyDiscountRupees(walletPoints, loyaltyRules);
  const ptsProgress = Math.min(100, walletPoints % 100);

  return (
    <div className="flex flex-col relative z-[1]">
      {/* HERO HEADER + LOYALTY CARD */}
      <section className="py-12 sm:py-16 border-b border-[#D7C2B9]/55">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 flex flex-col gap-3">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
              Offers, Scoop Club &amp; Bulk Party Orders
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1D1B17]">
              Sweet Rewards &amp; Party Packages
            </h1>
            <p className="text-sm sm:text-base text-[#52443D] leading-relaxed max-w-2xl">
              Apply active cafe promo codes in 1 click, redeem Scoop Club loyalty points, or lock in
              15%–25% bulk party pricing with complimentary One More Scoop branded balloons.
            </p>
          </div>

          {/* Scoop Club Loyalty Points Card */}
          <div className="lg:col-span-5 rounded-3xl bg-[#411902] text-white p-6 sm:p-7 shadow-lg flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FEB693]">
                  Scoop Club Loyalty Wallet
                </p>
                <p className="font-mono text-3xl font-bold tabular-nums mt-1">
                  {walletPoints.toLocaleString('en-IN')} pts
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center text-[#FEB693]">
                <Award className="w-6 h-6" />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs text-white/80">
                <span>
                  {loyaltyRules.redeemPointsPerRupee} pts = ₹1 off (Min {loyaltyRules.effectiveMinRedeemPoints} pts)
                </span>
                <span className="font-mono font-semibold text-[#FEB693] tabular-nums">
                  ₹{redeemableValue} redeemable
                  {walletAllowance.usableBalancePoints > 0 && walletAllowance.remainderFromWallet > 0
                    ? ` (${walletAllowance.usableBalancePoints} pts)`
                    : ''}
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#FEB693] transition-all"
                  style={{ width: `${walletPoints >= 100 ? 100 : ptsProgress}%` }}
                />
              </div>
              <p className="text-[11px] text-white/75 leading-relaxed">
                Up to {loyaltyRules.maxBillRedeemPercent}% of bill payable via points
                {walletAllowance.remainderFromWallet > 0
                  ? ` · ${walletAllowance.remainderFromWallet} leftover pt stays safely in wallet`
                  : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs text-white/75">
                Earn +{loyaltyRules.pointsPer100} pts per ₹100 paid
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {onBrowseMenu && walletAllowance.usableBalancePoints >= loyaltyRules.effectiveMinRedeemPoints && (
                  <button
                    type="button"
                    onClick={onBrowseMenu}
                    className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Use in Menu →
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="px-4 py-1.5 rounded-full bg-[#FEB693] text-[#411902] text-xs font-bold hover:opacity-95 cursor-pointer whitespace-nowrap"
                >
                  {profile.name ? 'View My Club' : 'Join Scoop Club'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ACTIVE PROMO CODES */}
      <section className="py-12 sm:py-14 bg-[#F9F3EB] border-b border-[#D7C2B9]/55">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                Live Storefront Vouchers
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1">
                Active Promo Codes
              </h2>
            </div>
            <p className="text-xs text-[#52443D]">
              Click any voucher below to apply it immediately and open your Cart
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {activeCampaigns.map((camp) => (
              <article
                key={camp.id}
                className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-6 flex flex-col justify-between gap-4 hover:-translate-y-0.5 hover:shadow-md transition-all min-w-0 overflow-hidden"
              >
                <div className="flex flex-col gap-2.5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A5374F]">
                      <Tag className="w-3.5 h-3.5" />
                      <span>{camp.categoryScope || 'All Menu Items'}</span>
                    </span>
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-[#F9F3EB] border border-dashed border-[#411902]/40 text-[#411902]">
                      {camp.offerCode}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#1D1B17]">
                    {camp.title}
                  </h3>
                  <p className="text-xs text-[#52443D] leading-relaxed">{camp.discountText}</p>
                </div>

                <div className="pt-3 border-t border-[#D7C2B9]/50 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-[#85746C]">
                    {camp.minSubtotal ? `Min bill ₹${camp.minSubtotal}` : 'No minimum'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onApplyPromoAndOpenCart(camp.offerCode)}
                    className="px-4 py-2 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Apply {camp.offerCode}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 3 BULK PACKAGES */}
      <section className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
              Pre-Built Celebration &amp; Corporate Bundles
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1">
              Bulk Party Packages
            </h2>
            <p className="text-sm text-[#52443D] mt-1">
              Choose any package below to auto-fill our Bulk Party Order Request Form with matching
              tier discounts.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {activePackages.map((pkg) => {
              const isSelected = selectedPkgTitle === pkg.title;
              return (
                <article
                  key={pkg.id}
                  className={`rounded-3xl bg-white border p-6 flex flex-col justify-between gap-5 transition-all ${
                    isSelected
                      ? 'border-[#411902] ring-2 ring-[#411902]/15 shadow-md'
                      : 'border-[#D7C2B9]/80 hover:-translate-y-0.5 hover:shadow-md'
                  }`}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1E6B43]">
                        {pkg.savingsBadge}
                      </span>
                      <PartyPopper className="w-4 h-4 text-[#A5374F]" />
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#1D1B17]">
                      {pkg.title}
                    </h3>
                    <p className="text-xs text-[#85746C]">{pkg.audience}</p>
                    <ul className="flex flex-col gap-2 pt-2">
                      {pkg.includes.map((line) => (
                        <li
                          key={line}
                          className="flex items-start gap-2 text-xs text-[#52443D] leading-snug"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#1E6B43] shrink-0 mt-0.5" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-4 border-t border-[#D7C2B9]/55 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] text-[#85746C] block">Starting at</span>
                      <span className="font-mono text-xl font-bold text-[#1D1B17] tabular-nums">
                        ₹{pkg.startingPrice.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectPackage(pkg)}
                      className="px-4 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Select Package
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* INTERACTIVE BULK ORDER REQUEST FORM */}
      <section ref={formRef} className="pb-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-white border border-[#D7C2B9] p-6 sm:p-10 shadow-sm flex flex-col gap-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                  Direct Outlet Catering Desk
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1">
                  Request a Bulk Party Order
                </h2>
                {selectedPkgTitle && (
                  <p className="text-xs font-semibold text-[#1E6B43] mt-1">
                    Pre-filled from: {selectedPkgTitle}
                  </p>
                )}
              </div>
              <div className="text-right">
                <span className="text-[11px] text-[#85746C] block">Estimated Package Quote</span>
                <span className="font-mono text-2xl font-bold text-[#411902] tabular-nums">
                  ₹{estimatedQuote.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Highlighted Tier Advantage Summary Box (#F9F3EB) */}
            <div className="rounded-2xl bg-[#F9F3EB] border border-[#D7C2B9] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-[#411902] text-[#FEB693] flex items-center justify-center shrink-0">
                  <Percent className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#411902]">
                    {activeTierConfig.discountPct}% Tier Bulk Savings Unlocked ({activeTierConfig.label})
                  </p>
                  <p className="text-xs text-[#52443D] mt-0.5 flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5 text-[#A5374F] shrink-0" />
                    <span>{activeTierConfig.balloonNote}</span>
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E6B43] shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Includes Logo Balloons</span>
              </span>
            </div>

            {submittedRef && (
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#1E6B43]/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#1E6B43]">
                    Bulk Request Logged · Reference {submittedRef.id}
                  </p>
                  <p className="text-sm font-semibold text-[#1D1B17] mt-1">
                    Thank you! Our Renukoot event coordinator received your {submittedRef.tier}{' '}
                    inquiry (Est. ₹{submittedRef.quote.toLocaleString('en-IN')}) and will call
                    within 30 minutes.
                  </p>
                </div>
                <span className="font-mono text-sm font-bold px-3 py-1.5 rounded-full bg-white border border-[#1E6B43]/30 text-[#1E6B43] shrink-0">
                  {submittedRef.id}
                </span>
              </div>
            )}

            <form onSubmit={handleSubmitBulk} className="flex flex-col gap-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Event Type</span>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                    className="h-11 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  >
                    {eventTypeOptions.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Guest Count Tier</span>
                  <select
                    value={guestTier}
                    onChange={(e) => setGuestTier(e.target.value)}
                    className="h-11 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  >
                    {BULK_GUEST_TIERS.map((tier) => (
                      <option key={tier.label} value={tier.label}>
                        {tier.label} ({tier.discountPct}% Off)
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-[#411902]">
                  Menu Mix (Select all that apply)
                </span>
                <div className="flex flex-wrap gap-2">
                  {MENU_MIX_OPTIONS.map((opt) => {
                    const active = menuMix.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleMix(opt)}
                        className={`px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#411902] text-white border-[#411902]'
                            : 'bg-[#F3EDE5] text-[#52443D] border-transparent hover:border-[#D7C2B9]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Event Date</span>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    required
                    className="h-11 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902] sm:col-span-2">
                  <span>Venue / Locality</span>
                  <input
                    type="text"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="e.g. Hindalco Officer Club, Pipri, Anpara..."
                    required
                    className="h-11 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Contact Name</span>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Your full name"
                    required
                    className="h-11 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>WhatsApp / Phone Number</span>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 98XXX XXXXX"
                    required
                    className="h-11 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                <span>Flavour Preferences or Cake Message (Optional)</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Tell us preferred gelato flavours, cake weight, or pastel balloon theme..."
                  className="p-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                />
              </label>

              {formError && (
                <p className="text-xs font-semibold text-[#B91C1C]">{formError}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <p className="text-xs text-[#85746C]">
                  Synced live with One More Scoop Renukoot Admin Catering Desk.
                </p>
                <button
                  type="submit"
                  className="px-7 py-3 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  Submit Bulk Inquiry
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
