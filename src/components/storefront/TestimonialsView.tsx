import React, { useMemo, useState } from 'react';
import { CheckCircle2, Quote, Send, Star } from 'lucide-react';
import { CustomerReview, ReviewTopic } from '../../types/oms';
import { CustomerProfile, LOCAL_AREAS } from '../../types/storefront';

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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function TestimonialsView({
  reviews,
  profile,
  autoApprove = true,
  onAddReview,
}: TestimonialsViewProps) {
  const [selectedTopic, setSelectedTopic] = useState<'All' | ReviewTopic>('All');
  const [showForm, setShowForm] = useState(false);

  const [customerName, setCustomerName] = useState(profile.name || '');
  const [locality, setLocality] = useState<string>(LOCAL_AREAS[0]);
  const [topic, setTopic] = useState<ReviewTopic>('Ice Cream & Waffles');
  const [occasionOrOrder, setOccasionOrOrder] = useState('');
  const [rating, setRating] = useState<5 | 4 | 3 | 2 | 1>(5);
  const [quote, setQuote] = useState('');
  const [justSubmitted, setJustSubmitted] = useState(false);

  const approvedReviews = useMemo(
    () => reviews.filter((r) => r.approved),
    [reviews]
  );

  const avgRating = useMemo(() => {
    if (approvedReviews.length === 0) return '5.0';
    const total = approvedReviews.reduce((sum, r) => sum + r.rating, 0);
    return (total / approvedReviews.length).toFixed(1);
  }, [approvedReviews]);

  const qualityMetrics = useMemo(() => {
    const totalCount = approvedReviews.length;
    if (totalCount === 0) {
      return [
        { label: '5-Star Guest Ratings', pct: 100 },
        { label: '4–5 Star Overall Satisfaction', pct: 100 },
        { label: 'Featured Celebration Reviews', pct: 100 },
      ];
    }
    const fiveStarPct = Math.round(
      (approvedReviews.filter((r) => r.rating === 5).length / totalCount) * 100
    );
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
  }, [approvedReviews]);

  const featuredSpotlight = useMemo(
    () => approvedReviews.find((r) => r.featured) ?? approvedReviews[0],
    [approvedReviews]
  );

  const filteredReviews = useMemo(() => {
    if (selectedTopic === 'All') return approvedReviews;
    return approvedReviews.filter((r) => r.topic === selectedTopic);
  }, [approvedReviews, selectedTopic]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !quote.trim()) return;
    onAddReview({
      customerName: customerName.trim(),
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

  return (
    <div className="flex flex-col relative z-[1]">
      {/* RATING SCORECARD & FEATURED CELEBRATION SPOTLIGHT */}
      <section className="py-12 sm:py-16 border-b border-[#D7C2B9]/55">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                Verified Guest Voices
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1D1B17] mt-1">
                Customer Reviews &amp; Celebration Stories
              </h1>
            </div>
            <button
              type="button"
              onClick={() => {
                setJustSubmitted(false);
                setShowForm((prev) => !prev);
              }}
              className="px-5 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              {showForm ? 'Close Review Form' : 'Write a Review'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Overall Scorecard */}
            <div className="lg:col-span-5 rounded-3xl bg-white border border-[#D7C2B9]/80 p-7 flex flex-col justify-between gap-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="font-mono text-5xl font-bold text-[#1D1B17] tabular-nums">
                    {avgRating}
                  </span>
                  <span className="font-mono text-lg text-[#85746C] ml-1">/ 5.0</span>
                  <div className="flex items-center gap-1 mt-2 text-[#C98A1A]">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className="w-4 h-4 fill-[#C98A1A]" />
                    ))}
                  </div>
                  <p className="text-xs text-[#52443D] mt-1.5 font-medium">
                    {approvedReviews.length} Verified Guest Reviews across Sonbhadra &amp; Singrauli
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E6B43]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Verified</span>
                </span>
              </div>

              <div className="flex flex-col gap-3.5 pt-2 border-t border-[#D7C2B9]/50">
                {qualityMetrics.map((m) => (
                  <div key={m.label} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#52443D]">{m.label}</span>
                      <span className="font-mono font-bold text-[#1D1B17] tabular-nums">
                        {m.pct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F3EDE5] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#411902]"
                        style={{ width: `${m.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Featured Celebration Testimonial Spotlight (#411902) */}
            {featuredSpotlight && (
              <article className="lg:col-span-7 rounded-3xl bg-[#411902] text-white p-7 sm:p-9 flex flex-col justify-between gap-6 shadow-md">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FEB693]">
                    Featured Celebration Spotlight
                  </span>
                  <Quote className="w-7 h-7 text-[#FEB693]/70" />
                </div>

                <p className="font-display text-xl sm:text-2xl leading-relaxed text-white">
                  &ldquo;{featuredSpotlight.quote}&rdquo;
                </p>

                <div className="pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#FEB693] text-[#411902] font-bold text-xs flex items-center justify-center shrink-0">
                      {getInitials(featuredSpotlight.customerName)}
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-white">
                        {featuredSpotlight.customerName}
                      </p>
                      <p className="text-xs text-white/75">
                        {featuredSpotlight.locality} · {featuredSpotlight.occasionOrOrder}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-[#FEB693]">
                    {Array.from({ length: featuredSpotlight.rating }).map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-[#FEB693]" />
                    ))}
                  </div>
                </div>
              </article>
            )}
          </div>
        </div>
      </section>

      {/* WRITE A REVIEW FORM (COLLAPSIBLE) */}
      {showForm && (
        <section className="bg-[#F9F3EB] py-10 border-b border-[#D7C2B9]/55">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
            <form
              onSubmit={handleSubmit}
              className="rounded-3xl bg-white border border-[#D7C2B9] p-6 sm:p-8 flex flex-col gap-5 shadow-sm"
            >
              <div>
                <h2 className="font-display text-2xl font-bold text-[#1D1B17]">
                  Share Your One More Scoop Experience
                </h2>
                <p className="text-xs text-[#52443D] mt-1">
                  {autoApprove
                    ? 'Your review appears immediately at the top of our community wall.'
                    : 'Your review is sent directly to our parlour team for quick verification before publishing.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Your Name</span>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Priya Tiwari"
                    required
                    className="h-11 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Locality</span>
                  <select
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    className="h-11 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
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
                  <span>Category</span>
                  <select
                    value={topic}
                    onChange={(e) => setTopic(e.target.value as ReviewTopic)}
                    className="h-11 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  >
                    {TOPICS.filter((t) => t !== 'All').map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>What did you order? (Optional)</span>
                  <input
                    type="text"
                    value={occasionOrOrder}
                    onChange={(e) => setOccasionOrOrder(e.target.value)}
                    placeholder="e.g. Belgian Dark Truffle & Hazelnut Brew"
                    className="h-11 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </label>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#411902]">Your Rating</span>
                <div className="flex items-center gap-2">
                  {([1, 2, 3, 4, 5] as const).map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-1.5 rounded-lg hover:bg-[#F9F3EB] cursor-pointer"
                      aria-label={`Rate ${star} stars`}
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= rating
                            ? 'text-[#C98A1A] fill-[#C98A1A]'
                            : 'text-[#D7C2B9]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                <span>Your Review</span>
                <textarea
                  rows={3}
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  placeholder="Share what you loved about the flavour, warmth, or celebration setup..."
                  required
                  className="p-3.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                />
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-5 py-2.5 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#52443D] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Publish Review</span>
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {/* TOPIC FILTER TABS & REVIEWS GRID */}
      <section className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          {justSubmitted && (
            <div className="rounded-2xl bg-[#ECFDF5] border border-[#1E6B43]/30 px-5 py-3.5 text-sm font-medium text-[#1E6B43]">
              {autoApprove
                ? 'Thank you! Your review has been published to our storefront wall.'
                : 'Thank you! Your review has been received by our team for moderation.'}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {TOPICS.map((t) => {
              const active = selectedTopic === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSelectedTopic(t)}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#411902] text-white'
                      : 'bg-[#F3EDE5] text-[#52443D] hover:bg-[#E7DDD1]'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredReviews.map((rev) => (
              <article
                key={rev.id}
                className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-6 flex flex-col justify-between gap-4 hover:-translate-y-0.5 hover:shadow-md transition-all"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-[#C98A1A]">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-4 h-4 fill-[#C98A1A]" />
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E6B43]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verified</span>
                    </span>
                  </div>

                  <p className="text-sm text-[#1D1B17] leading-relaxed">
                    &ldquo;{rev.quote}&rdquo;
                  </p>

                  {rev.ownerReply && (
                    <div className="rounded-xl bg-[#F9F3EB] p-3 text-xs text-[#52443D]">
                      <span className="font-bold text-[#411902] block mb-0.5">
                        One More Scoop Reply:
                      </span>
                      {rev.ownerReply}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[#D7C2B9]/45 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#F9F3EB] border border-[#D7C2B9] text-[#411902] font-bold text-xs flex items-center justify-center shrink-0">
                    {getInitials(rev.customerName)}
                  </div>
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
        </div>
      </section>
    </div>
  );
}
