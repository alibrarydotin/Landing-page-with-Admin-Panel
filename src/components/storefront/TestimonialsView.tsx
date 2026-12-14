import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  PenLine,
  Quote,
  Send,
  Star,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { CustomerReview, ReviewTopic } from '../../types/oms';
import { CustomerProfile, LOCAL_AREAS } from '../../types/storefront';
import { optimizeImageLightweight } from '../../utils/imageUpload';

interface TestimonialsViewProps {
  reviews: CustomerReview[];
  profile: CustomerProfile;
  autoApprove?: boolean;
  onAddReview: (review: Omit<CustomerReview, 'id'>) => void;
}

const TOPICS: Array<'All' | ReviewTopic> = [
  'All',
  'Ice Cream & Waffles',
  'Pasta & Cold Coffee',
  'Events & Bulk Orders',
  'Cakes & Gifting',
];

const RATING_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  5: 'Extraordinary',
  4: 'Really Enjoyed',
  3: 'Good Experience',
  2: 'Could Be Better',
  1: 'Needs Attention',
};

const QUICK_HIGHLIGHTS = [
  { label: 'Rich Artisanal Flavour', snippet: 'Rich, creamy artisanal flavours that stood out immediately.' },
  { label: 'Warm Hospitality', snippet: 'Warm, attentive hospitality from the Renukoot parlour team.' },
  { label: 'Celebration Setup', snippet: 'Thoughtful celebration presentation that every guest loved.' },
  { label: 'Fresh & Hygienic', snippet: 'Immaculate freshness, hygiene, and beautifully plated servings.' },
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function GuestAvatar({
  name,
  avatarUrl,
  size = 'md',
  variant = 'light',
}: {
  name: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'light' | 'dark';
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const sizeCls =
    size === 'lg'
      ? 'w-20 h-20 text-xl'
      : size === 'md'
        ? 'w-11 h-11 text-sm'
        : 'w-9 h-9 text-xs';

  const frameCls =
    variant === 'dark'
      ? 'ring-2 ring-[#E6B980]/40 ring-offset-2 ring-offset-[#1C0E08]'
      : 'border border-[#D7C2B9]';

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name || 'Guest profile'}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeCls} ${frameCls} rounded-full object-cover shrink-0 bg-[#2B170E]`}
      />
    );
  }

  return (
    <div
      className={`${sizeCls} ${frameCls} rounded-full font-display font-bold flex items-center justify-center shrink-0 ${
        variant === 'dark'
          ? 'bg-gradient-to-br from-[#F5D8A8] to-[#D49752] text-[#26130B]'
          : 'bg-[#F9F1E6] text-[#411902]'
      }`}
    >
      {getInitials(name || 'Guest')}
    </div>
  );
}

export function TestimonialsView({
  reviews,
  profile,
  autoApprove = true,
  onAddReview,
}: TestimonialsViewProps) {
  const [selectedTopic, setSelectedTopic] = useState<'All' | ReviewTopic>('All');
  const [showForm, setShowForm] = useState(false);
  const [spotlightIdx, setSpotlightIdx] = useState(0);

  const [customerName, setCustomerName] = useState(profile.name || '');
  const [locality, setLocality] = useState<string>(
    LOCAL_AREAS.includes(profile.locality as (typeof LOCAL_AREAS)[number])
      ? profile.locality
      : LOCAL_AREAS[0]
  );
  const [avatarUrl, setAvatarUrl] = useState<string>(profile.avatarUrl || '');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [topic, setTopic] = useState<ReviewTopic>('Ice Cream & Waffles');
  const [occasionOrOrder, setOccasionOrOrder] = useState('');
  const [rating, setRating] = useState<5 | 4 | 3 | 2 | 1>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [quote, setQuote] = useState('');
  const [justSubmitted, setJustSubmitted] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (profile.name && !customerName) {
      setCustomerName(profile.name);
    }
    if (profile.avatarUrl && !avatarUrl) {
      setAvatarUrl(profile.avatarUrl);
    }
  }, [profile.name, profile.avatarUrl]);

  const approvedReviews = useMemo(
    () => reviews.filter((r) => r.approved),
    [reviews]
  );

  const avgRating = useMemo(() => {
    if (approvedReviews.length === 0) return '5.0';
    const total = approvedReviews.reduce((sum, r) => sum + r.rating, 0);
    return (total / approvedReviews.length).toFixed(1);
  }, [approvedReviews]);

  const fiveStarPct = useMemo(() => {
    if (approvedReviews.length === 0) return 100;
    return Math.round(
      (approvedReviews.filter((r) => r.rating === 5).length / approvedReviews.length) * 100
    );
  }, [approvedReviews]);

  const uniqueLocalitiesCount = useMemo(() => {
    const set = new Set(
      approvedReviews
        .map((r) => r.locality.split(',')[0]?.trim().toLowerCase())
        .filter(Boolean)
    );
    return Math.max(set.size, 1);
  }, [approvedReviews]);

  const qualityMetrics = useMemo(() => {
    const totalCount = approvedReviews.length;
    if (totalCount === 0) {
      return [
        { label: '5-Star Guest Ratings', pct: 100 },
        { label: '4–5 Star Overall Satisfaction', pct: 100 },
        { label: 'Parlour & Café Rating Score', pct: 100 },
      ];
    }
    const positivePct = Math.round(
      (approvedReviews.filter((r) => r.rating >= 4).length / totalCount) * 100
    );
    const cafeReviews = approvedReviews.filter(
      (r) => r.topic === 'Ice Cream & Waffles' || r.topic === 'Pasta & Cold Coffee'
    );
    const cafeSatisfaction =
      cafeReviews.length > 0
        ? Math.round(
            (cafeReviews.reduce((s, r) => s + r.rating, 0) / (cafeReviews.length * 5)) * 100
          )
        : positivePct;
    return [
      { label: '5-Star Guest Ratings', pct: fiveStarPct },
      { label: '4–5 Star Overall Satisfaction', pct: positivePct },
      { label: 'Parlour & Café Rating Score', pct: cafeSatisfaction },
    ];
  }, [approvedReviews, fiveStarPct]);

  const spotlightReviews = useMemo(() => {
    const featured = approvedReviews.filter((r) => r.featured);
    const restFiveStar = approvedReviews.filter((r) => !r.featured && r.rating === 5);
    const combined = [...featured, ...restFiveStar];
    if (combined.length > 0) return combined.slice(0, 5);
    return approvedReviews.slice(0, 5);
  }, [approvedReviews]);

  const activeSpotlight =
    spotlightReviews.length > 0
      ? spotlightReviews[spotlightIdx % spotlightReviews.length]
      : undefined;

  const activeSpotlightNumber =
    spotlightReviews.length > 0
      ? (spotlightIdx % spotlightReviews.length) + 1
      : 0;

  const handlePrevSpotlight = () => {
    if (spotlightReviews.length <= 1) return;
    setSpotlightIdx((prev) => (prev - 1 + spotlightReviews.length) % spotlightReviews.length);
  };

  const handleNextSpotlight = () => {
    if (spotlightReviews.length <= 1) return;
    setSpotlightIdx((prev) => (prev + 1) % spotlightReviews.length);
  };

  const topicCounts = useMemo(() => {
    const counts: Record<string, number> = { All: approvedReviews.length };
    TOPICS.forEach((t) => {
      if (t !== 'All') {
        counts[t] = approvedReviews.filter((r) => r.topic === t).length;
      }
    });
    return counts;
  }, [approvedReviews]);

  const filteredReviews = useMemo(() => {
    if (selectedTopic === 'All') return approvedReviews;
    return approvedReviews.filter((r) => r.topic === selectedTopic);
  }, [approvedReviews, selectedTopic]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    setAvatarUploading(true);
    try {
      const processed = await optimizeImageLightweight(file, {
        maxWidth: 320,
        maxHeight: 320,
        maxTargetBytes: 45 * 1024,
        quality: 0.88,
        preserveTransparency: true,
      });
      setAvatarUrl(processed.dataUrl);
    } catch (err) {
      setAvatarError(
        err instanceof Error ? err.message : 'Please select a valid PNG, JPEG, or WebP photo.'
      );
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleApplyHighlight = (snippet: string) => {
    setQuote((prev) => {
      const trimmed = prev.trim();
      if (trimmed.includes(snippet)) return prev;
      const next = trimmed ? `${trimmed} ${snippet}` : snippet;
      return next.slice(0, 420);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !quote.trim()) return;
    onAddReview({
      customerName: customerName.trim(),
      customerAvatarUrl: avatarUrl || undefined,
      locality,
      occasionOrOrder: occasionOrOrder.trim() || 'Renukoot Flagship Visit',
      topic,
      rating,
      quote: quote.trim(),
      visitDate: 'Just now',
      featured: false,
      approved: autoApprove,
      source: 'Storefront',
    });
    setQuote('');
    setOccasionOrOrder('');
    setJustSubmitted(true);
    setShowForm(false);
    setSelectedTopic('All');
  };

  const displayRating = (hoverRating ?? rating) as 1 | 2 | 3 | 4 | 5;

  return (
    <div className="flex flex-col relative z-[1]">
      {/* RATING SCORECARD & FEATURED CELEBRATION SPOTLIGHT */}
      <section className="py-12 sm:py-16 border-b border-[#D7C2B9]/55">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-9">
          {/* Editorial Section Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-[0.14em] text-[#A5374F]">
                Verified Guest Voices
              </p>
              <h1 className="font-display text-3xl sm:text-[2.6rem] leading-[1.15] font-bold text-[#1D1B17] mt-1.5 text-balance">
                Customer Reviews &amp; Celebration Stories
              </h1>
              <p className="text-sm text-[#6B5A52] mt-2 leading-relaxed">
                Authentic impressions from our Renukoot flagship parlour, bespoke birthday gelato
                bars, and private family celebrations across Sonbhadra &amp; Singrauli.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setJustSubmitted(false);
                setShowForm((prev) => !prev);
              }}
              className="inline-flex items-center justify-center gap-2 self-start sm:self-end px-6 py-3 rounded-full bg-gradient-to-b from-[#4B1E05] to-[#341302] hover:from-[#5D2608] hover:to-[#411902] text-[#FFF9F2] text-xs font-semibold tracking-wide shadow-[0_10px_24px_-12px_rgba(65,25,2,0.6)] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C98A1A] focus-visible:ring-offset-2"
            >
              {showForm ? (
                <>
                  <X className="w-3.5 h-3.5 text-[#E6B980]" />
                  <span>Close Review Form</span>
                </>
              ) : (
                <>
                  <PenLine className="w-3.5 h-3.5 text-[#E6B980]" />
                  <span>Write a Review</span>
                </>
              )}
            </button>
          </div>

          {/* Balanced Two-Column Hospitality Showcase */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-stretch">
            {/* LEFT: Sculpted Warm-Porcelain Rating Ledger */}
            <div className="lg:col-span-5 relative overflow-hidden rounded-[28px] bg-[#FFFDF9] border border-[#D7C2B9]/85 shadow-[0_20px_50px_-32px_rgba(65,25,2,0.22)] p-7 sm:p-8 flex flex-col justify-between gap-7">
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C98A1A]/75 to-transparent"
              />

              {/* Score Hero Row */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-display text-6xl sm:text-[4rem] leading-none font-bold text-[#1D1B17] tabular-nums tracking-tight">
                      {avgRating}
                    </span>
                    <span className="font-mono text-base text-[#8C7A72] tabular-nums">
                      / 5.0
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 mt-3">
                    <div
                      className="flex items-center gap-1 text-[#C98A1A]"
                      aria-label={`Average rating ${avgRating} out of 5 stars`}
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} className="w-4 h-4 fill-[#C98A1A]" />
                      ))}
                    </div>
                    <span className="text-xs font-semibold text-[#411902]">
                      Rated Excellent
                    </span>
                  </div>
                  <p className="text-xs text-[#6B5A52] mt-2 leading-relaxed">
                    Based on{' '}
                    <span className="font-semibold text-[#1D1B17] tabular-nums">
                      {approvedReviews.length}
                    </span>{' '}
                    verified parlour &amp; event reviews
                  </p>
                </div>

                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E6B43] shrink-0 pt-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Verified</span>
                </div>
              </div>

              {/* Middle Editorial Snapshot Strip */}
              <div className="grid grid-cols-3 divide-x divide-[#D7C2B9]/55 border-y border-[#D7C2B9]/55 py-4">
                <div className="pr-3">
                  <p className="font-mono text-xl font-bold text-[#411902] tabular-nums">
                    {approvedReviews.length}
                  </p>
                  <p className="text-[11px] font-medium text-[#7A6961] mt-0.5">
                    Guest Voices
                  </p>
                </div>
                <div className="px-3">
                  <p className="font-mono text-xl font-bold text-[#411902] tabular-nums">
                    {fiveStarPct}%
                  </p>
                  <p className="text-[11px] font-medium text-[#7A6961] mt-0.5">
                    5-Star Share
                  </p>
                </div>
                <div className="pl-3">
                  <p className="font-mono text-xl font-bold text-[#411902] tabular-nums">
                    {uniqueLocalitiesCount}+
                  </p>
                  <p className="text-[11px] font-medium text-[#7A6961] mt-0.5">
                    Local Areas
                  </p>
                </div>
              </div>

              {/* Refined Satisfaction Breakdown Bars */}
              <div className="flex flex-col gap-4">
                {qualityMetrics.map((m) => (
                  <div key={m.label} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#4A3D36]">{m.label}</span>
                      <span className="font-mono font-bold text-[#1D1B17] tabular-nums">
                        {m.pct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F1E8DD] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#411902] via-[#7A3516] to-[#C98A1A] transition-all duration-300"
                        style={{ width: `${m.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* RIGHT: Royal Velvet-Espresso Celebration Spotlight Folio */}
            {activeSpotlight && (
              <article className="lg:col-span-7 relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#2B170E] via-[#21110A] to-[#160B06] border border-[#E6B980]/25 text-[#FFFDF9] p-7 sm:p-10 flex flex-col justify-between gap-7 shadow-[0_26px_64px_-28px_rgba(22,11,6,0.6)]">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#E6B980]/85 to-transparent"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#E6B980]/[0.09] blur-3xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-28 -left-20 w-64 h-64 rounded-full bg-[#A5374F]/[0.12] blur-3xl"
                />

                {/* Top Editorial Bar + Interactive Story Switcher */}
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold tracking-[0.14em] text-[#E6B980]">
                      Featured Celebration Spotlight
                    </span>
                    <span aria-hidden="true" className="text-[#E6B980]/40">
                      ·
                    </span>
                    <span className="text-[#D7C2B9] font-medium">
                      {activeSpotlight.topic}
                    </span>
                  </div>

                  {spotlightReviews.length > 1 ? (
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-[#E6B980]/80 tabular-nums mr-1">
                        {String(activeSpotlightNumber).padStart(2, '0')} /{' '}
                        {String(spotlightReviews.length).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={handlePrevSpotlight}
                        aria-label="Previous featured celebration story"
                        className="w-9 h-9 rounded-full border border-[#E6B980]/25 bg-white/[0.04] hover:bg-[#E6B980]/15 hover:border-[#E6B980]/55 text-[#F5D8A8] flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6B980]"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNextSpotlight}
                        aria-label="Next featured celebration story"
                        className="w-9 h-9 rounded-full border border-[#E6B980]/25 bg-white/[0.04] hover:bg-[#E6B980]/15 hover:border-[#E6B980]/55 text-[#F5D8A8] flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6B980]"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <Quote className="w-7 h-7 text-[#E6B980]/45" aria-hidden="true" />
                  )}
                </div>

                {/* Editorial Pull-Quote Block */}
                <div className="relative z-10 flex flex-col gap-4 my-auto">
                  <Quote
                    className="w-8 h-8 text-[#E6B980]/45 -mb-1"
                    aria-hidden="true"
                  />
                  <blockquote className="font-display italic font-normal text-xl sm:text-[1.6rem] leading-[1.58] tracking-[0.01em] text-[#FFF9F2]">
                    &ldquo;{activeSpotlight.quote}&rdquo;
                  </blockquote>
                  <p className="text-xs font-medium text-[#E6B980]/90 tracking-[0.02em]">
                    {activeSpotlight.occasionOrOrder}
                  </p>
                </div>

                {/* Host Attribution Footer */}
                <div className="relative z-10 pt-5 border-t border-[#E6B980]/20 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <GuestAvatar
                      name={activeSpotlight.customerName}
                      avatarUrl={activeSpotlight.customerAvatarUrl}
                      size="md"
                      variant="dark"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-[15px] text-[#FFFDF9] tracking-[0.01em] truncate">
                        {activeSpotlight.customerName}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#D7C2B9] mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-[#E6B980]/80 shrink-0" />
                        <span className="truncate">{activeSpotlight.locality}</span>
                        <span aria-hidden="true" className="text-[#E6B980]/40">
                          ·
                        </span>
                        <span className="whitespace-nowrap">{activeSpotlight.visitDate}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
                    <div
                      className="flex items-center gap-1 text-[#F0C27B]"
                      aria-label={`Rated ${activeSpotlight.rating} out of 5 stars`}
                    >
                      {Array.from({ length: activeSpotlight.rating }).map((_, i) => (
                        <Star key={i} className="w-4 h-4 fill-[#F0C27B]" />
                      ))}
                    </div>
                    <span className="text-[11px] font-medium text-[#D7C2B9]/85">
                      Verified Celebration Host
                    </span>
                  </div>
                </div>
              </article>
            )}
          </div>
        </div>
      </section>

      {/* LUXURY SPLIT GUESTBOOK REVIEW COMPOSER (COLLAPSIBLE) */}
      {showForm && (
        <section className="bg-[#F6EFE6] py-10 sm:py-12 border-b border-[#D7C2B9]/60">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <form
              onSubmit={handleSubmit}
              className="rounded-[28px] overflow-hidden border border-[#D7C2B9]/90 bg-[#FFFDF9] shadow-[0_26px_64px_-32px_rgba(65,25,2,0.28)] grid grid-cols-1 lg:grid-cols-12"
            >
              {/* LEFT PANEL: Velvet-Espresso Guest Profile Portrait & Live Wall Preview */}
              <div className="lg:col-span-5 relative overflow-hidden bg-gradient-to-br from-[#2B170E] via-[#21110A] to-[#160B06] text-[#FFFDF9] p-7 sm:p-9 flex flex-col justify-between gap-7">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#E6B980]/85 to-transparent"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#E6B980]/[0.09] blur-3xl"
                />

                {/* Top Editorial Intro */}
                <div className="relative z-10">
                  <p className="text-xs font-semibold tracking-[0.14em] text-[#E6B980]">
                    Guestbook Composer
                  </p>
                  <h2 className="font-display text-2xl sm:text-[1.75rem] leading-[1.2] font-bold text-[#FFFDF9] mt-1.5 text-balance">
                    Share Your One More Scoop Experience
                  </h2>
                  <p className="text-xs text-[#D7C2B9] mt-2 leading-relaxed">
                    {autoApprove
                      ? 'Your review and profile portrait appear live at the top of our community wall immediately.'
                      : 'Your review is shared with our Renukoot parlour desk for quick verification before publishing.'}
                  </p>
                </div>

                {/* Guest Profile Picture & Upload Studio */}
                <div className="relative z-10 flex items-center gap-4 pt-5 border-t border-[#E6B980]/20">
                  <div className="relative shrink-0">
                    <GuestAvatar
                      name={customerName || 'Guest'}
                      avatarUrl={avatarUrl}
                      size="lg"
                      variant="dark"
                    />
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={avatarUploading}
                      aria-label="Upload profile photo"
                      className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#E6B980] hover:bg-[#F5D8A8] text-[#26130B] flex items-center justify-center shadow-md border-2 border-[#1D0F09] transition-colors cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                    </button>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-base text-[#FFFDF9] truncate">
                      {customerName.trim() || 'Your Name'}
                    </p>
                    <p className="text-xs text-[#D7C2B9] truncate mt-0.5">
                      {locality} · {topic}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-2.5">
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={avatarUploading}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6B980]/35 bg-white/[0.06] hover:bg-[#E6B980]/15 text-[11px] font-semibold text-[#F5D8A8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Camera className="w-3 h-3" />
                        <span>
                          {avatarUploading
                            ? 'Optimizing...'
                            : avatarUrl
                              ? 'Change Photo'
                              : 'Upload Photo'}
                        </span>
                      </button>
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setAvatarUrl('');
                            setAvatarError(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[#D7C2B9] hover:text-[#FFFDF9] hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                    {avatarError && (
                      <p className="text-[11px] text-[#FEB693] mt-1.5">{avatarError}</p>
                    )}
                  </div>
                </div>

                {/* Live Guest Wall Preview */}
                <div className="relative z-10 pt-5 border-t border-[#E6B980]/20 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold tracking-[0.1em] text-[#E6B980]">
                      Live Card Preview
                    </span>
                    <div className="flex items-center gap-1 text-[#F0C27B]">
                      {Array.from({ length: displayRating }).map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-[#F0C27B]" />
                      ))}
                      <span className="font-mono text-[11px] text-[#F5D8A8] ml-1 tabular-nums">
                        {displayRating}.0
                      </span>
                    </div>
                  </div>

                  <p className="font-display italic text-[15px] leading-relaxed text-[#FFF9F2]/90 min-h-[3.5rem]">
                    &ldquo;
                    {quote.trim() ||
                      'Share what delighted you — from our signature Belgian Dark Truffle gelato to a warm family celebration at Renukoot.'}
                    &rdquo;
                  </p>

                  <p className="text-[11px] text-[#D7C2B9]/85 truncate">
                    {occasionOrOrder.trim() || 'Renukoot Flagship Visit'} · Just now
                  </p>
                </div>
              </div>

              {/* RIGHT PANEL: Crisp Warm-Porcelain Form Studio */}
              <div className="lg:col-span-7 p-7 sm:p-9 flex flex-col justify-between gap-6">
                <div className="flex flex-col gap-5">
                  {/* Interactive 5-Star Rating Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#D7C2B9]/50">
                    <div>
                      <span className="text-xs font-semibold text-[#411902] block">
                        Overall Experience Rating
                      </span>
                      <span className="text-[11px] text-[#7A6961]">
                        Tap a star to rate your parlour visit or celebration
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div
                        className="flex items-center gap-1"
                        onMouseLeave={() => setHoverRating(null)}
                      >
                        {([1, 2, 3, 4, 5] as const).map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRating(star)}
                            onMouseEnter={() => setHoverRating(star)}
                            className="p-1.5 rounded-lg hover:bg-[#FAF4EC] transition-colors cursor-pointer"
                            aria-label={`Rate ${star} stars`}
                          >
                            <Star
                              className={`w-6 h-6 transition-transform duration-150 ${
                                star <= displayRating
                                  ? 'text-[#C98A1A] fill-[#C98A1A] scale-105'
                                  : 'text-[#D7C2B9]'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <span className="text-xs font-semibold text-[#411902] min-w-[6.5rem] text-right tabular-nums">
                        {displayRating}.0 · {RATING_LABELS[displayRating]}
                      </span>
                    </div>
                  </div>

                  {/* Guest Details Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                      <span>Your Name</span>
                      <div className="relative">
                        <User className="w-4 h-4 text-[#8C7A72] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="e.g. Priya Tiwari"
                          required
                          className="w-full h-11 pl-10 pr-3.5 rounded-[12px] border border-[#D7C2B9] bg-[#FAF6F0]/65 text-sm font-medium text-[#1D1B17] placeholder:text-[#9E8D84] focus:outline-none focus:bg-white focus:border-[#411902] focus:ring-2 focus:ring-[#411902]/10 transition-colors"
                        />
                      </div>
                    </label>

                    <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                      <span>Locality</span>
                      <select
                        value={locality}
                        onChange={(e) => setLocality(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-[12px] border border-[#D7C2B9] bg-[#FAF6F0]/65 text-sm font-medium text-[#1D1B17] focus:outline-none focus:bg-white focus:border-[#411902] focus:ring-2 focus:ring-[#411902]/10 transition-colors"
                      >
                        {LOCAL_AREAS.map((area) => (
                          <option key={area} value={area}>
                            {area}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                      <span>Experience Category</span>
                      <select
                        value={topic}
                        onChange={(e) => setTopic(e.target.value as ReviewTopic)}
                        className="w-full h-11 px-3.5 rounded-[12px] border border-[#D7C2B9] bg-[#FAF6F0]/65 text-sm font-medium text-[#1D1B17] focus:outline-none focus:bg-white focus:border-[#411902] focus:ring-2 focus:ring-[#411902]/10 transition-colors"
                      >
                        {TOPICS.filter((t) => t !== 'All').map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                      <span>Dish or Occasion (Optional)</span>
                      <input
                        type="text"
                        value={occasionOrOrder}
                        onChange={(e) => setOccasionOrOrder(e.target.value)}
                        placeholder="e.g. Belgian Dark Truffle & Hazelnut Brew"
                        className="w-full h-11 px-3.5 rounded-[12px] border border-[#D7C2B9] bg-[#FAF6F0]/65 text-sm font-medium text-[#1D1B17] placeholder:text-[#9E8D84] focus:outline-none focus:bg-white focus:border-[#411902] focus:ring-2 focus:ring-[#411902]/10 transition-colors"
                      />
                    </label>
                  </div>

                  {/* Quick Highlight Insert Controls */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-[#411902]">
                      Quick Highlights (Click to add)
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {QUICK_HIGHLIGHTS.map((item) => {
                        const added = quote.includes(item.snippet);
                        return (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => handleApplyHighlight(item.snippet)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              added
                                ? 'bg-[#411902] text-[#FFFDF9] border-[#411902]'
                                : 'bg-[#FAF4EC] text-[#52443D] border-[#D7C2B9]/80 hover:border-[#411902]/50 hover:text-[#1D1B17]'
                            }`}
                          >
                            {added ? `✓ ${item.label}` : `+ ${item.label}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Review Message Textarea */}
                  <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                    <div className="flex items-center justify-between gap-2">
                      <span>Your Review</span>
                      <span className="font-mono text-[11px] font-medium text-[#8C7A72] tabular-nums">
                        {quote.length} / 420
                      </span>
                    </div>
                    <textarea
                      rows={4}
                      maxLength={420}
                      value={quote}
                      onChange={(e) => setQuote(e.target.value)}
                      placeholder="Share what you loved about the flavour, warmth, or celebration setup..."
                      required
                      className="w-full p-3.5 rounded-[12px] border border-[#D7C2B9] bg-[#FAF6F0]/65 text-sm text-[#1D1B17] placeholder:text-[#9E8D84] leading-relaxed focus:outline-none focus:bg-white focus:border-[#411902] focus:ring-2 focus:ring-[#411902]/10 transition-colors resize-y"
                    />
                  </label>
                </div>

                {/* Composer Footer Bar */}
                <div className="pt-4 border-t border-[#D7C2B9]/55 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-[#7A6961] inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1E6B43] shrink-0" />
                    <span>Verified Renukoot Storefront Guestbook</span>
                  </p>
                  <div className="flex items-center gap-2.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => setShowForm(false)}
                      className="px-5 py-2.5 rounded-full border border-[#D7C2B9] hover:bg-[#F6EFE6] text-xs font-semibold text-[#52443D] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-gradient-to-b from-[#4B1E05] to-[#341302] hover:from-[#5D2608] hover:to-[#411902] text-[#FFFDF9] text-xs font-semibold shadow-[0_10px_22px_-12px_rgba(65,25,2,0.65)] hover:-translate-y-0.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Send className="w-3.5 h-3.5 text-[#E6B980]" />
                      <span>Publish Review</span>
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </section>
      )}

      {/* TOPIC FILTER TABS & REVIEWS GRID */}
      <section className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          {justSubmitted && (
            <div className="rounded-2xl bg-[#ECFDF5] border border-[#1E6B43]/30 px-5 py-3.5 text-sm font-medium text-[#1E6B43] flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {autoApprove
                  ? 'Thank you! Your review has been published to our storefront wall.'
                  : 'Thank you! Your review has been received by our team for moderation.'}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D7C2B9]/55 pb-5">
            <div className="flex flex-wrap items-center gap-2">
              {TOPICS.map((t) => {
                const active = selectedTopic === t;
                const count = topicCounts[t] ?? 0;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSelectedTopic(t)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#411902] text-[#FFFDF9] shadow-sm'
                        : 'bg-[#F5EFE6] text-[#52443D] hover:bg-[#EAE0D3] hover:text-[#1D1B17]'
                    }`}
                  >
                    <span>{t}</span>
                    <span
                      className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                        active ? 'text-[#E6B980]' : 'text-[#85746C]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#7A6961] tabular-nums">
              Showing {filteredReviews.length} of {approvedReviews.length} verified reviews
            </p>
          </div>

          {filteredReviews.length === 0 ? (
            <div className="rounded-3xl bg-[#FFFDF9] border border-[#D7C2B9]/75 p-10 text-center flex flex-col items-center gap-3">
              <p className="font-display text-xl font-bold text-[#1D1B17]">
                No reviews in this category yet
              </p>
              <p className="text-xs text-[#6B5A52] max-w-md">
                Be the first guest to share your thoughts on {selectedTopic}.
              </p>
              <button
                type="button"
                onClick={() => {
                  if (selectedTopic !== 'All') setTopic(selectedTopic);
                  setShowForm(true);
                }}
                className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <PenLine className="w-3.5 h-3.5" />
                <span>Write the First Review</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="group rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/80 p-6 flex flex-col justify-between gap-5 hover:-translate-y-0.5 hover:border-[#C98A1A]/55 hover:shadow-[0_16px_38px_-24px_rgba(65,25,2,0.24)] transition-all duration-200"
                >
                  <div className="flex flex-col gap-3.5">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#D7C2B9]/35">
                      <div
                        className="flex items-center gap-2"
                        aria-label={`Rated ${rev.rating} out of 5 stars`}
                      >
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`w-4 h-4 ${
                                n <= rev.rating
                                  ? 'text-[#C88412] fill-[#E2A52B]'
                                  : 'text-[#DCCBC0] fill-[#F4ECE2]'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="font-mono text-xs font-bold text-[#411902] tabular-nums">
                          {rev.rating}.0
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E6B43]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Verified</span>
                      </span>
                    </div>

                    <p className="text-[14.5px] text-[#261E19] leading-[1.7]">
                      &ldquo;{rev.quote}&rdquo;
                    </p>

                    <p className="text-[11.5px] font-medium text-[#7A6961]">
                      <span>{rev.occasionOrOrder}</span>
                      <span aria-hidden="true" className="mx-1.5 text-[#C9B3A8]">
                        ·
                      </span>
                      <span>{rev.topic}</span>
                    </p>

                    {rev.ownerReply && (
                      <div className="rounded-xl bg-[#FAF4EC] border border-[#D7C2B9]/55 p-3.5 text-xs text-[#52443D] leading-relaxed">
                        <span className="font-semibold text-[#411902] block mb-1">
                          One More Scoop Reply
                        </span>
                        {rev.ownerReply}
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-[#D7C2B9]/50 flex items-center gap-3">
                    <GuestAvatar
                      name={rev.customerName}
                      avatarUrl={rev.customerAvatarUrl}
                      size="sm"
                      variant="light"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#1D1B17] truncate">
                        {rev.customerName}
                      </p>
                      <p className="text-xs text-[#85746C] truncate">
                        {rev.locality} · {rev.visitDate}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
