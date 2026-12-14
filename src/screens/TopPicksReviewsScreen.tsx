import React, { useMemo, useState } from 'react';
import { MenuThumbnail } from '../components/MenuThumbnail';
import { useOms } from '../context/OmsContext';
import { CustomerReview, ReviewTopic } from '../types/oms';

const TOPICS: ('All' | ReviewTopic)[] = [
  'All',
  'Ice Cream & Waffles',
  'Pasta & Cold Coffee',
  'Events & Bulk Orders',
  'Cakes & Gifting',
];

type ModerationFilter = 'all' | 'approved' | 'pending' | 'featured' | 'storefront';

function getReviewTopicIcon(topic: ReviewTopic): string {
  switch (topic) {
    case 'Ice Cream & Waffles':
      return 'icecream';
    case 'Pasta & Cold Coffee':
      return 'local_cafe';
    case 'Events & Bulk Orders':
      return 'celebration';
    case 'Cakes & Gifting':
      return 'cake';
    default:
      return 'reviews';
  }
}

export function TopPicksReviewsScreen() {
  const {
    mostLoved,
    lovedCombos,
    menuItems,
    reviews,
    settings,
    updateSettings,
    updateLovedOrderCount,
    toggleComboActive,
    addLovedCombo,
    deleteLovedCombo,
    toggleReviewApproved,
    toggleReviewFeatured,
    replyToReview,
    addReview,
    deleteReview,
    setActiveModule,
    setStorefrontSection,
  } = useOms();

  const [tab, setTab] = useState<'reviews' | 'top-picks'>('reviews');
  const [topicFilter, setTopicFilter] = useState<'All' | ReviewTopic>('All');
  const [statusFilter, setStatusFilter] = useState<ModerationFilter>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Add review modal
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [revName, setRevName] = useState('');
  const [revLocality, setRevLocality] = useState('Renukoot, Sonbhadra');
  const [revOrder, setRevOrder] = useState('');
  const [revTopic, setRevTopic] = useState<ReviewTopic>('Ice Cream & Waffles');
  const [revRating, setRevRating] = useState<CustomerReview['rating']>(5);
  const [revQuote, setRevQuote] = useState('');

  // Add combo modal
  const [showComboModal, setShowComboModal] = useState(false);
  const [comboTitle, setComboTitle] = useState('');
  const [comboSubtitle, setComboSubtitle] = useState('');
  const [comboTag, setComboTag] = useState('Popular Pairing');

  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (topicFilter !== 'All' && r.topic !== topicFilter) return false;
      if (statusFilter === 'approved' && !r.approved) return false;
      if (statusFilter === 'pending' && r.approved) return false;
      if (statusFilter === 'featured' && !r.featured) return false;
      if (statusFilter === 'storefront' && r.source !== 'Storefront') return false;
      return true;
    });
  }, [reviews, topicFilter, statusFilter]);

  const approvedCount = reviews.filter((r) => r.approved).length;
  const pendingCount = reviews.filter((r) => !r.approved).length;
  const featuredCount = reviews.filter((r) => r.featured).length;
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : '5.0';

  const autoApproveEnabled = settings.autoApproveCustomerReviews !== false;

  const handleToggleAutoApprove = () => {
    updateSettings({
      ...settings,
      autoApproveCustomerReviews: !autoApproveEnabled,
    });
  };

  const handleAddReview = (e: React.FormEvent) => {
    e.preventDefault();
    addReview({
      customerName: revName.trim(),
      locality: revLocality.trim(),
      occasionOrOrder: revOrder.trim() || 'Storefront Visit',
      topic: revTopic,
      rating: revRating,
      quote: revQuote.trim(),
      visitDate: 'Just now',
      featured: false,
      approved: true,
      source: 'Admin',
    });
    setRevName('');
    setRevOrder('');
    setRevQuote('');
    setShowReviewModal(false);
  };

  const handleAddCombo = (e: React.FormEvent) => {
    e.preventDefault();
    addLovedCombo({
      title: comboTitle.trim(),
      subtitle: comboSubtitle.trim(),
      comboTag: comboTag.trim() || 'Guest Favourite',
      itemIds: menuItems.slice(0, 2).map((m) => m.id),
      active: true,
    });
    setComboTitle('');
    setComboSubtitle('');
    setShowComboModal(false);
  };

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Header Switch */}
      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-1 p-1 rounded-md bg-light-surface-container-low">
          <button
            type="button"
            onClick={() => setTab('reviews')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'reviews'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              reviews
            </span>
            <span>Customer Feedback &amp; Reviews ({reviews.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('top-picks')}
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'top-picks'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              emoji_events
            </span>
            <span>Top Picks #1–#6 &amp; Combos ({lovedCombos.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-md">
          <div className="flex items-center gap-gutter-md font-mono text-body-sm text-light-on-surface-variant tabular-nums">
            <span>Score: {avgRating} ★</span>
            <span>Published: {approvedCount}/{reviews.length}</span>
            {pendingCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-semibold">
                {pendingCount} Pending
              </span>
            )}
            <span>Spotlight: {featuredCount}</span>
          </div>
          {tab === 'reviews' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStorefrontSection('reviews');
                  setActiveModule('storefront-preview');
                }}
                className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  open_in_new
                </span>
                <span>Preview Feedback Page</span>
              </button>
              <button
                type="button"
                onClick={() => setShowReviewModal(true)}
                className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  add
                </span>
                <span>Add Review</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowComboModal(true)}
              className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                add
              </span>
              <span>Add Combo</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: CUSTOMER FEEDBACK & REVIEWS MODERATION */}
      {tab === 'reviews' && (
        <div className="flex flex-col gap-gutter-lg">
          {/* Landing Page Feedback Publish Rule Bar */}
          <div className="rounded-lg bg-light-surface-container-lowest p-gutter-md border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  verified
                </span>
              </div>
              <div>
                <p className="font-title text-title-sm text-light-on-surface">
                  Landing Page Customer Feedback Moderation Rule
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {autoApproveEnabled
                    ? 'New customer feedback submitted on the Landing Page goes live immediately (you can hide or reply anytime).'
                    : 'New customer feedback waits in your Pending Approval queue before showing on the Landing Page.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleAutoApprove}
              className={`px-4 py-2 rounded-full font-label text-label-sm cursor-pointer transition-colors ${
                autoApproveEnabled
                  ? 'bg-success-container text-on-success-container'
                  : 'bg-warning-container text-on-warning-container'
              }`}
            >
              {autoApproveEnabled ? 'Auto-Publish Live: ON' : 'Manual Admin Approval: ON'}
            </button>
          </div>

          {/* Moderation & Topic Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low w-fit">
              {TOPICS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopicFilter(t)}
                  className={`px-gutter-md py-gutter-xs rounded-sm font-label text-label-sm transition-colors whitespace-nowrap cursor-pointer ${
                    topicFilter === t
                      ? 'bg-light-secondary text-light-on-secondary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low w-fit">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'approved', label: `Published (${approvedCount})` },
                  { id: 'pending', label: `Pending (${pendingCount})` },
                  { id: 'featured', label: `Featured (${featuredCount})` },
                  { id: 'storefront', label: 'From Website' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1 rounded-sm font-label text-label-sm transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === f.id
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredReviews.length === 0 ? (
            <div className="rounded-lg border border-dashed border-light-outline-variant p-8 text-center text-body-sm text-light-on-surface-variant bg-light-surface-container-lowest">
              No reviews match the selected filters right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
              {filteredReviews.map((rev) => (
                <article
                  key={rev.id}
                  className={`rounded-lg bg-light-surface-container-lowest p-gutter-xl border shadow-sm flex flex-col justify-between gap-gutter-md ${
                    rev.featured
                      ? 'border-light-secondary ring-1 ring-light-secondary/20'
                      : !rev.approved
                        ? 'border-warning/60'
                        : 'border-light-outline-variant/60'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-start gap-3 min-w-0">
                        {rev.customerAvatarUrl ? (
                          <img
                            src={rev.customerAvatarUrl}
                            alt={rev.customerName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover border border-light-outline-variant shrink-0 bg-light-surface-container-low"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                              {getReviewTopicIcon(rev.topic)}
                            </span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-label text-label-sm text-light-secondary">
                              {rev.topic} · {rev.visitDate}
                            </span>
                            {rev.source === 'Storefront' && (
                              <span className="px-2 py-0.5 rounded-full bg-info-container text-on-info-container text-[10px] font-semibold">
                                Website Feedback
                              </span>
                            )}
                          </div>
                          <h3 className="font-title text-title-md text-light-on-surface truncate">
                            {rev.customerName}
                          </h3>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {rev.locality} · {rev.occasionOrOrder}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-label-md text-warning shrink-0 tabular-nums">
                        {'★'.repeat(rev.rating)}
                        <span className="opacity-30">{'☆'.repeat(Math.max(0, 5 - rev.rating))}</span>
                      </span>
                    </div>

                    <p className="font-body text-body-md text-light-on-surface leading-relaxed mt-3 italic">
                      &ldquo;{rev.quote}&rdquo;
                    </p>

                    {rev.ownerReply && (
                      <div className="mt-3 rounded-md bg-light-surface-container-low p-gutter-md border border-light-outline-variant/40">
                        <span className="font-label text-label-sm text-light-primary block">
                          Owner Reply (One More Scoop)
                        </span>
                        <p className="font-body text-body-sm text-light-on-surface mt-0.5">
                          {rev.ownerReply}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="pt-gutter-md border-t border-light-outline-variant/40 flex flex-col gap-gutter-sm">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={replyDrafts[rev.id] ?? ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                        }
                        placeholder="Write an owner reply (shows live on Landing Page)..."
                        className="flex-1 px-gutter-md py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const txt = replyDrafts[rev.id] ?? '';
                          if (!txt.trim()) return;
                          replyToReview(rev.id, txt);
                          setReplyDrafts((prev) => ({ ...prev, [rev.id]: '' }));
                        }}
                        className="px-gutter-md py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer"
                      >
                        Reply
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleReviewFeatured(rev.id)}
                        className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm border cursor-pointer ${
                          rev.featured
                            ? 'bg-light-secondary text-light-on-secondary border-light-secondary'
                            : 'border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                      >
                        {rev.featured ? '★ Featured Spotlight' : '☆ Set Featured'}
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleReviewApproved(rev.id)}
                          className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm cursor-pointer ${
                            rev.approved
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          {rev.approved ? 'Published' : 'Approve & Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteReview(rev.id)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-light-error/30 bg-light-error-container/40 hover:bg-light-error hover:text-white text-light-error font-label text-label-sm transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            delete
                          </span>
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: TOP PICKS LEADERBOARD & COMBOS */}
      {tab === 'top-picks' && (
        <div className="flex flex-col gap-gutter-xl">
          <section className="flex flex-col gap-gutter-md">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  emoji_events
                </span>
              </div>
              <h2 className="font-title text-title-lg text-light-on-surface">
                #1 – #6 Most Loved Products Leaderboard (#top-picks)
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
              {mostLoved.map((entry) => {
                const dish = menuItems.find((m) => m.id === entry.itemId) ?? menuItems[0];
                return (
                  <article
                    key={entry.itemId}
                    className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-md"
                  >
                    <div>
                      <div className="flex items-center gap-gutter-md mb-3">
                        <div className="w-16 h-16 rounded-md overflow-hidden shrink-0">
                          <MenuThumbnail item={dish} />
                        </div>
                        <div className="min-w-0">
                          <span className="font-mono text-label-sm text-light-secondary block">
                            #{entry.rank} · {entry.popularityTag}
                          </span>
                          <h3 className="font-title text-title-md text-light-on-surface truncate">
                            {dish.name}
                          </h3>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {entry.crownTitle}
                          </p>
                        </div>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                        {entry.whyCustomersLoveIt}
                      </p>
                    </div>

                    <div className="pt-gutter-md border-t border-light-outline-variant/40 flex items-center justify-between gap-2">
                      <div className="font-mono text-body-sm text-light-on-surface tabular-nums">
                        <span>{entry.reorderRate} repeat</span> · <span>★ {entry.rating}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label className="font-label text-label-sm text-light-on-surface-variant">
                          Orders/mo
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={entry.ordersThisMonth}
                          onChange={(e) =>
                            updateLovedOrderCount(entry.itemId, Number(e.target.value))
                          }
                          className="w-20 px-2 py-1 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm text-right tabular-nums"
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="flex flex-col gap-gutter-md">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  auto_awesome
                </span>
              </div>
              <h2 className="font-title text-title-lg text-light-on-surface">
                Curated 1-Click Guest Combos
              </h2>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg">
              {lovedCombos.map((combo) => (
                <article
                  key={combo.id}
                  className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <span className="font-label text-label-sm text-light-secondary">
                          {combo.comboTag}
                        </span>
                        <h3 className="font-headline text-headline-md text-light-on-surface mt-1">
                          {combo.title}
                        </h3>
                      </div>
                      <div className="w-10 h-10 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                          fastfood
                        </span>
                      </div>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                      {combo.subtitle}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleComboActive(combo.id)}
                      className={`flex-1 py-gutter-sm rounded-full font-label text-label-md transition-colors cursor-pointer ${
                        combo.active
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-surface-container text-light-on-surface-variant'
                      }`}
                    >
                      {combo.active ? 'Active' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLovedCombo(combo.id)}
                      className="px-3 py-gutter-sm rounded-full text-light-error hover:bg-light-error-container/40 font-label text-label-sm cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Add Review Modal */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">Add Guest Review</h2>
              <button type="button" onClick={() => setShowReviewModal(false)} className="cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddReview} className="p-gutter-xl flex flex-col gap-gutter-md">
              <input
                type="text"
                required
                value={revName}
                onChange={(e) => setRevName(e.target.value)}
                placeholder="Customer Name"
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <div className="grid grid-cols-2 gap-gutter-sm">
                <input
                  type="text"
                  value={revLocality}
                  onChange={(e) => setRevLocality(e.target.value)}
                  placeholder="Locality"
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
                <select
                  value={revRating}
                  onChange={(e) => setRevRating(Number(e.target.value) as CustomerReview['rating'])}
                  className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                >
                  <option value={5}>★★★★★ (5)</option>
                  <option value={4}>★★★★☆ (4)</option>
                  <option value={3}>★★★☆☆ (3)</option>
                  <option value={2}>★★☆☆☆ (2)</option>
                  <option value={1}>★☆☆☆☆ (1)</option>
                </select>
              </div>
              <select
                value={revTopic}
                onChange={(e) => setRevTopic(e.target.value as ReviewTopic)}
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              >
                {TOPICS.filter((t): t is ReviewTopic => t !== 'All').map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={revOrder}
                onChange={(e) => setRevOrder(e.target.value)}
                placeholder="Item or Event Ordered"
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <textarea
                rows={3}
                required
                value={revQuote}
                onChange={(e) => setRevQuote(e.target.value)}
                placeholder="Customer review quote..."
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowReviewModal(false)} className="px-4 py-2 font-label text-label-md cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer">
                  Publish Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Combo Modal */}
      {showComboModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">Add Guest Combo</h2>
              <button type="button" onClick={() => setShowComboModal(false)} className="cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddCombo} className="p-gutter-xl flex flex-col gap-gutter-md">
              <input
                type="text"
                required
                value={comboTitle}
                onChange={(e) => setComboTitle(e.target.value)}
                placeholder="Combo Title"
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <input
                type="text"
                required
                value={comboSubtitle}
                onChange={(e) => setComboSubtitle(e.target.value)}
                placeholder="Items Included (e.g. Alfredo Pasta + Cold Coffee)"
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <input
                type="text"
                value={comboTag}
                onChange={(e) => setComboTag(e.target.value)}
                placeholder="Highlight Tag"
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowComboModal(false)} className="px-4 py-2 font-label text-label-md cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer">
                  Save Combo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
