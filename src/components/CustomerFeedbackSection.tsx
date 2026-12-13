import React, { useMemo, useRef, useState } from 'react';
import { CustomerReview, LandingThemeSettings, ReviewTopic, StorefrontCustomerAccount } from '../types/oms';

const REVIEW_TOPICS: ('All' | ReviewTopic)[] = [
  'All',
  'Ice Cream & Waffles',
  'Pasta & Cold Coffee',
  'Events & Bulk Orders',
  'Cakes & Gifting',
];

const RATING_LABELS: Record<number, string> = {
  5: 'Absolutely Loved It!',
  4: 'Really Great Experience',
  3: 'Good & Enjoyable',
  2: 'Could Be Better',
  1: 'Needs Improvement',
};

function getInitials(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'G'
  );
}

interface CustomerFeedbackSectionProps {
  reviews: CustomerReview[];
  theme: LandingThemeSettings;
  borderRadius: string;
  iconCls: string;
  autoApprove: boolean;
  storefrontAccount: StorefrontCustomerAccount | null;
  onSubmitFeedback: (review: Omit<CustomerReview, 'id'>) => void;
}

export function CustomerFeedbackSection({
  reviews,
  theme,
  borderRadius,
  iconCls,
  autoApprove,
  storefrontAccount,
  onSubmitFeedback,
}: CustomerFeedbackSectionProps) {
  const [topicFilter, setTopicFilter] = useState<'All' | ReviewTopic>('All');
  const [name, setName] = useState(storefrontAccount?.name ?? '');
  const [locality, setLocality] = useState(
    storefrontAccount?.locality ?? 'Hindalco Colony, Renukoot'
  );
  const [orderedItem, setOrderedItem] = useState('');
  const [topic, setTopic] = useState<ReviewTopic>('Ice Cream & Waffles');
  const [rating, setRating] = useState<CustomerReview['rating']>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [quote, setQuote] = useState('');
  const [submittedState, setSubmittedState] = useState<'idle' | 'published' | 'pending'>('idle');
  const formRef = useRef<HTMLFormElement | null>(null);

  const publishedReviews = useMemo(
    () =>
      reviews
        .filter((r) => r.approved)
        .sort((a, b) => Number(b.featured) - Number(a.featured)),
    [reviews]
  );

  const filteredReviews = useMemo(() => {
    if (topicFilter === 'All') return publishedReviews;
    return publishedReviews.filter((r) => r.topic === topicFilter);
  }, [publishedReviews, topicFilter]);

  const ratingStats = useMemo(() => {
    const total = publishedReviews.length;
    if (total === 0) {
      return {
        avg: '5.0',
        total: 0,
        breakdown: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: 0, pct: 0 })),
      };
    }
    const sum = publishedReviews.reduce((acc, r) => acc + r.rating, 0);
    const breakdown = [5, 4, 3, 2, 1].map((stars) => {
      const count = publishedReviews.filter((r) => r.rating === stars).length;
      return { stars, count, pct: Math.round((count / total) * 100) };
    });
    return {
      avg: (sum / total).toFixed(1),
      total,
      breakdown,
    };
  }, [publishedReviews]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !quote.trim()) return;
    onSubmitFeedback({
      customerName: name.trim(),
      locality: locality.trim() || 'Renukoot, Sonbhadra',
      occasionOrOrder: orderedItem.trim() || 'Storefront Visit',
      topic,
      rating,
      quote: quote.trim(),
      visitDate: 'Just now',
      featured: false,
      approved: autoApprove,
      source: 'Storefront',
    });
    setOrderedItem('');
    setQuote('');
    setRating(5);
    setSubmittedState(autoApprove ? 'published' : 'pending');
  };

  const scrollToForm = () => {
    setSubmittedState('idle');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const activeStars = hoverRating ?? rating;

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Editorial Rating Summary Hero */}
      <section
        className="border shadow-sm overflow-hidden"
        style={{
          backgroundColor: theme.surfaceColor,
          borderColor: `${theme.primaryColor}22`,
          borderRadius,
        }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Score & Editorial Heading */}
          <div
            className="lg:col-span-7 p-gutter-xl flex flex-col justify-between gap-5"
            style={{
              background: `linear-gradient(135deg, ${theme.primaryColor}0A, ${theme.secondaryColor}0D)`,
            }}
          >
            <div className="flex flex-col gap-2">
              <span
                className="text-xs font-semibold uppercase tracking-[0.18em]"
                style={{ color: theme.secondaryColor }}
              >
                Guest Voices · Renukoot &amp; Sonbhadra
              </span>
              <h2
                className="text-3xl sm:text-4xl font-bold leading-tight"
                style={{ fontFamily: `"${theme.displayFont}", serif`, color: theme.primaryColor }}
              >
                Loved by Families, Dessert Lovers &amp; Celebrations
              </h2>
              <p className="text-sm opacity-80 leading-relaxed max-w-xl">
                Every scoop, waffle, eggless celebration cake, and live gelato cart is handcrafted with care. Read authentic stories from our guests or share your own sweet memory below.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={scrollToForm}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
                style={{ backgroundColor: theme.primaryColor, borderRadius }}
              >
                <span className={`${iconCls} text-lg`} aria-hidden="true">
                  rate_review
                </span>
                <span>Write Your Feedback</span>
              </button>
              <span className="text-xs font-medium opacity-75">
                {ratingStats.total} Verified Guest Reviews Published
              </span>
            </div>
          </div>

          {/* Right: Aggregate Score & Star Distribution */}
          <div className="lg:col-span-5 p-gutter-xl border-t lg:border-t-0 lg:border-l border-black/10 flex flex-col justify-center gap-4">
            <div className="flex items-center gap-4">
              <div
                className="text-5xl font-bold tabular-nums leading-none"
                style={{ fontFamily: `"${theme.displayFont}", serif`, color: theme.primaryColor }}
              >
                {ratingStats.avg}
              </div>
              <div className="flex flex-col gap-0.5">
                <div className="text-amber-500 text-lg tracking-wider" aria-label={`${ratingStats.avg} out of 5 stars`}>
                  ★★★★★
                </div>
                <span className="text-xs opacity-75">
                  Out of 5.0 · {ratingStats.total} guest stories
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              {ratingStats.breakdown.map((row) => (
                <div key={row.stars} className="flex items-center gap-2.5 text-xs">
                  <span className="w-8 font-mono font-semibold opacity-80">{row.stars} ★</span>
                  <div className="flex-1 h-2 rounded-full bg-black/8 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${row.pct}%`,
                        backgroundColor: row.stars >= 4 ? theme.secondaryColor : `${theme.primaryColor}70`,
                      }}
                    />
                  </div>
                  <span className="w-9 text-right font-mono opacity-70 tabular-nums">{row.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Topic Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {REVIEW_TOPICS.map((t) => {
            const active = topicFilter === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTopicFilter(t)}
                className="px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer"
                style={{
                  borderRadius,
                  backgroundColor: active ? theme.primaryColor : theme.surfaceColor,
                  color: active ? '#FFFFFF' : theme.primaryColor,
                  borderColor: `${theme.primaryColor}28`,
                }}
              >
                {t === 'All' ? `All Voices (${publishedReviews.length})` : t}
              </button>
            );
          })}
        </div>
      </div>

      {/* Reviews Editorial Cards Grid */}
      {filteredReviews.length === 0 ? (
        <div
          className="p-10 text-center border border-dashed"
          style={{
            backgroundColor: theme.surfaceColor,
            borderColor: `${theme.primaryColor}30`,
            borderRadius,
          }}
        >
          <p className="text-sm opacity-75">
            No feedback in this category yet — be the first guest to share your experience below!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
          {filteredReviews.map((rev) => (
            <article
              key={rev.id}
              className="p-gutter-xl border shadow-xs flex flex-col justify-between gap-4 transition-transform hover:-translate-y-0.5"
              style={{
                backgroundColor: theme.surfaceColor,
                borderColor: rev.featured ? `${theme.secondaryColor}66` : `${theme.primaryColor}1E`,
                borderRadius,
              }}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center font-bold text-sm text-white shrink-0"
                      style={{
                        backgroundColor: rev.featured ? theme.secondaryColor : theme.primaryColor,
                      }}
                    >
                      {getInitials(rev.customerName)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3
                          className="text-base font-bold truncate"
                          style={{
                            fontFamily: `"${theme.displayFont}", serif`,
                            color: theme.primaryColor,
                          }}
                        >
                          {rev.customerName}
                        </h3>
                        {rev.featured && (
                          <span
                            className="text-[10px] font-bold uppercase tracking-wider shrink-0"
                            style={{ color: theme.secondaryColor }}
                          >
                            ★ Spotlight
                          </span>
                        )}
                      </div>
                      <p className="text-xs opacity-70 truncate">
                        {rev.locality} · {rev.visitDate}
                      </p>
                    </div>
                  </div>
                  <div className="text-amber-500 text-sm tracking-wider shrink-0" aria-label={`${rev.rating} stars`}>
                    {'★'.repeat(rev.rating)}
                    <span className="opacity-25">{'★'.repeat(Math.max(0, 5 - rev.rating))}</span>
                  </div>
                </div>

                <p className="text-sm sm:text-[15px] leading-relaxed opacity-90 italic">
                  &ldquo;{rev.quote}&rdquo;
                </p>
              </div>

              <div className="flex flex-col gap-3 pt-2 border-t border-black/8">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-75">
                  <span className="font-semibold" style={{ color: theme.primaryColor }}>
                    Tried: {rev.occasionOrOrder}
                  </span>
                  <span>{rev.topic}</span>
                </div>

                {rev.ownerReply && (
                  <div
                    className="p-3 rounded-md border-l-2 text-xs leading-relaxed"
                    style={{
                      backgroundColor: `${theme.backgroundColor}`,
                      borderLeftColor: theme.secondaryColor,
                    }}
                  >
                    <p
                      className="font-bold text-[11px] uppercase tracking-wider mb-1"
                      style={{ color: theme.secondaryColor }}
                    >
                      Response from One More Scoop
                    </p>
                    <p className="opacity-85">{rev.ownerReply}</p>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Share Your Feedback Composer */}
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="border shadow-sm p-gutter-xl flex flex-col gap-5"
        style={{
          backgroundColor: theme.surfaceColor,
          borderColor: `${theme.primaryColor}28`,
          borderRadius,
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/10 pb-4">
          <div className="flex items-start gap-3">
            <div
              className="w-11 h-11 rounded-lg flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: theme.secondaryColor }}
            >
              <span className={`${iconCls} text-2xl`} aria-hidden="true">
                favorite
              </span>
            </div>
            <div>
              <h3
                className="text-2xl font-bold"
                style={{ fontFamily: `"${theme.displayFont}", serif`, color: theme.primaryColor }}
              >
                Share Your Experience with One More Scoop
              </h3>
              <p className="text-xs opacity-75 mt-0.5">
                Visited our Hindalco Mall parlour or booked a celebration with us? Your feedback goes directly to our store team.
              </p>
            </div>
          </div>
        </div>

        {submittedState !== 'idle' && (
          <div
            className="p-4 rounded-md border flex flex-wrap items-center justify-between gap-3 text-sm"
            style={{
              backgroundColor: '#ECFDF5',
              borderColor: '#A7F3D0',
              color: '#065F46',
            }}
          >
            <div className="flex items-center gap-2.5">
              <span className={`${iconCls} text-xl`} aria-hidden="true">
                check_circle
              </span>
              <span>
                {submittedState === 'published'
                  ? 'Thank you for your kind feedback! Your review is now live on our Guest Voices wall.'
                  : 'Thank you! Your feedback has been received and sent to the One More Scoop team for review.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSubmittedState('idle')}
              className="text-xs font-semibold underline cursor-pointer"
            >
              Write another
            </button>
          </div>
        )}

        {/* Interactive Star Picker */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold">Your Rating *</label>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1" onMouseLeave={() => setHoverRating(null)}>
              {([1, 2, 3, 4, 5] as const).map((star) => (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoverRating(star)}
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} stars`}
                  className="text-3xl leading-none transition-transform hover:scale-110 cursor-pointer"
                  style={{ color: star <= activeStars ? '#F59E0B' : '#D6D3D1' }}
                >
                  ★
                </button>
              ))}
            </div>
            <span className="text-xs font-semibold" style={{ color: theme.secondaryColor }}>
              {RATING_LABELS[activeStars]} ({activeStars}/5)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <div>
            <label className="block text-xs font-semibold mb-1">Your Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Priya Srivastava"
              className="w-full px-3 py-2 text-sm border rounded-md bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Locality / Area</label>
            <input
              type="text"
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              placeholder="e.g. Hindalco Colony, Renukoot"
              className="w-full px-3 py-2 text-sm border rounded-md bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">What Did You Order?</label>
            <input
              type="text"
              value={orderedItem}
              onChange={(e) => setOrderedItem(e.target.value)}
              placeholder="e.g. Belgian Dark Truffle & Waffle"
              className="w-full px-3 py-2 text-sm border rounded-md bg-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">Experience Category</label>
          <div className="flex flex-wrap gap-1.5">
            {REVIEW_TOPICS.filter((t): t is ReviewTopic => t !== 'All').map((t) => {
              const active = topic === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopic(t)}
                  className="px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer"
                  style={{
                    borderRadius,
                    backgroundColor: active ? theme.secondaryColor : '#FFFFFF',
                    color: active ? '#FFFFFF' : theme.primaryColor,
                    borderColor: `${theme.primaryColor}30`,
                  }}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Your Feedback *</label>
          <textarea
            rows={3}
            required
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            placeholder="Tell us what you loved about the taste, ambience, freshness, or service..."
            className="w-full px-3 py-2.5 text-sm border rounded-md bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] opacity-65">
            {autoApprove
              ? 'Publishes immediately to Guest Voices & syncs to One More Scoop.'
              : 'Reviewed by our store team before publishing.'}
          </p>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 cursor-pointer"
            style={{ backgroundColor: theme.primaryColor, borderRadius }}
          >
            <span className={`${iconCls} text-lg`} aria-hidden="true">
              send
            </span>
            <span>Submit Feedback</span>
          </button>
        </div>
      </form>
    </div>
  );
}
