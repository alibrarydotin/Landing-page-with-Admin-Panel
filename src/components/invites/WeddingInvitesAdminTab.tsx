import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  Film,
  Image as ImageIcon,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { ImageUrlInputBar } from '../common/ImageUrlInputBar';
import { WeddingInviteScreen } from '../../screens/WeddingInviteScreen';
import {
  BAL_MANUHAR_PRESET_QUOTES,
  DEFAULT_ROYAL_FEAST_MENU,
  DEMO_WEDDING_INVITE,
  WEDDING_INVITE_THEMES,
  resolveSafeInviteImageUrl,
} from '../../data/weddingInviteSeed';
import {
  SACRED_EMBLEM_OPTIONS,
  SacredEmblemIcon,
} from './SacredSpiritualEmblem';
import {
  deleteWeddingInvite,
  saveWeddingInvite,
  setLiveInvitePreviewDraft,
  slugifyInviteCode,
  subscribeAllWeddingInvites,
  subscribeInviteRsvps,
} from '../../services/weddingInviteService';
import {
  WeddingFeastDietaryTag,
  WeddingHeroMediaType,
  WeddingInviteDoc,
  WeddingInviteFunction,
  WeddingInviteRsvpDoc,
  WeddingInviteThemeId,
  WeddingSpiritualEmblemId,
} from '../../types/weddingInvite';
import { isLikelyVideoUrl } from '../../utils/ambientPalette';

const DIETARY_TAG_OPTIONS: WeddingFeastDietaryTag[] = [
  'Pure Veg',
  'Jain',
  'Eggless',
  'Vegan',
];

function buildShareUrl(slug: string): string {
  if (typeof window === 'undefined') return `#/invite/${slug}`;
  return `${window.location.origin}/#/invite/${slug}`;
}

function buildWhatsAppShareUrl(invite: WeddingInviteDoc): string {
  const url = buildShareUrl(invite.slug);
  const text = `You are warmly invited to the wedding celebration of ${invite.coupleTitle}!\n${invite.weddingDateDisplay} · ${invite.venueName}\n\nOpen your interactive royal invitation here:\n${url}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function makeEmptyFunction(): WeddingInviteFunction {
  return {
    id: `fn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: 'New Ceremony',
    tagline: '',
    dateLabel: '',
    timeLabel: '',
    venueHall: '',
    dressCode: 'Traditional Festive',
    dressSwatches: [
      { name: 'Gold', hex: '#DFBA77' },
      { name: 'Ivory', hex: '#F6EFE2' },
    ],
    imageUrl: '',
  };
}

function makeBlankInvite(): WeddingInviteDoc {
  const nowIso = new Date().toISOString();
  return {
    slug: '',
    coupleTitle: '',
    brideName: '',
    groomName: '',
    monogram: '',
    familyLine: 'Together with their loving families',
    spiritualEmblem: 'ganesha',
    storyHeadline: 'Two Hearts, One Joyous Celebration',
    storyBody:
      'With immense joy and blessings of our elders, we invite you to celebrate our wedding festivities.',
    weddingDateDisplay: '15 December 2026',
    weddingDayOfWeek: 'Tuesday',
    muhuratTimeDisplay: 'Shubh Muhurat · 7:00 PM onwards',
    weddingIsoStart: '2026-12-15T19:00:00+05:30',
    weddingIsoEnd: '2026-12-15T23:30:00+05:30',
    venueName: '',
    venueAddress: '',
    googleMapsUrl: '',
    hashtag: '',
    themeId: 'royal-berry',
    coverPhotoUrl: DEMO_WEDDING_INVITE.coverPhotoUrl,
    galleryPhotos: [],
    functions: [makeEmptyFunction()],
    rsvpDeadlineLabel: '',
    contactLine: '',
    published: true,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

export const WeddingInvitesAdminTab: React.FC = () => {
  const [invites, setInvites] = useState<WeddingInviteDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [pendingDeleteSlug, setPendingDeleteSlug] = useState<string | null>(null);

  // Editor & instant in-app Preview state
  const [editing, setEditing] = useState<WeddingInviteDoc | null>(null);
  const [previewInvite, setPreviewInvite] = useState<WeddingInviteDoc | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // RSVP viewer state
  const [rsvpInvite, setRsvpInvite] = useState<WeddingInviteDoc | null>(null);
  const [rsvps, setRsvps] = useState<WeddingInviteRsvpDoc[]>([]);
  const [rsvpsLoading, setRsvpsLoading] = useState(false);

  // Quick-add Hero Media slide inputs
  const [newHeroUrl, setNewHeroUrl] = useState('');
  const [newHeroType, setNewHeroType] = useState<WeddingHeroMediaType>('image');
  const [newHeroCaption, setNewHeroCaption] = useState('');
  const [newHeroTheme, setNewHeroTheme] = useState<WeddingInviteThemeId | 'auto'>('auto');

  const openInstantPreview = (invite: WeddingInviteDoc) => {
    const draft = setLiveInvitePreviewDraft({
      ...invite,
      coupleTitle: invite.coupleTitle.trim() || 'Draft Wedding Invite',
      brideName: invite.brideName.trim() || 'Bride',
      groomName: invite.groomName.trim() || 'Groom',
      monogram: invite.monogram.trim() || 'B & G',
    });
    if (typeof document !== 'undefined') {
      const root = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      if (!document.fullscreenElement && !doc.webkitFullscreenElement) {
        try {
          if (typeof root.requestFullscreen === 'function') {
            const p = root.requestFullscreen();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } else if (typeof root.webkitRequestFullscreen === 'function') {
            root.webkitRequestFullscreen();
          }
        } catch {
          // Ignore browser fullscreen restriction gracefully
        }
      }
    }
    setPreviewInvite(draft);
  };

  useEffect(() => {
    const unsub = subscribeAllWeddingInvites(
      (list, meta) => {
        setInvites(list);
        setLoading(false);
        if (!meta.rulesPending) {
          setLoadError(null);
        }
      },
      (warningMsg) => {
        setLoading(false);
        setLoadError(warningMsg);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!rsvpInvite) {
      setRsvps([]);
      return;
    }
    setRsvpsLoading(true);
    const unsub = subscribeInviteRsvps(
      rsvpInvite.slug,
      (list) => {
        setRsvps(list);
        setRsvpsLoading(false);
      },
      () => setRsvpsLoading(false)
    );
    return () => unsub();
  }, [rsvpInvite]);

  const rsvpSummary = useMemo(() => {
    let yes = 0;
    let maybe = 0;
    let no = 0;
    let totalGuests = 0;
    for (const r of rsvps) {
      if (r.attending === 'yes') {
        yes += 1;
        totalGuests += Number(r.guestCount) || 1;
      } else if (r.attending === 'maybe') {
        maybe += 1;
      } else {
        no += 1;
      }
    }
    return { yes, maybe, no, totalGuests };
  }, [rsvps]);

  const handleCopyLink = async (slug: string) => {
    const url = buildShareUrl(slug);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      setCopiedSlug(null);
    }
  };

  const handleSaveInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.coupleTitle.trim()) {
      setSaveError('Couple Title is required (e.g. Aarav & Ananya).');
      return;
    }
    const safeSlug = slugifyInviteCode(editing.slug || editing.coupleTitle);
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      const result = await saveWeddingInvite({ ...editing, slug: safeSlug });
      setEditing(result.invite);
      if (result.rulesPending) {
        setSaveMessage(
          result.errorMessage ||
            `Saved at #/invite/${result.invite.slug} (publish firestore.rules for full dedicated collection sync).`
        );
      } else {
        setSaveMessage(`Saved & published live at #/invite/${result.invite.slug}`);
      }
      if (!result.savedToCloud && result.errorMessage) {
        setSaveError(result.errorMessage);
      }
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Could not save invite. Saved locally on this device.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (slug: string) => {
    try {
      await deleteWeddingInvite(slug);
      setPendingDeleteSlug(null);
      if (editing?.slug === slug) setEditing(null);
      if (rsvpInvite?.slug === slug) setRsvpInvite(null);
    } catch {
      setSaveError('Delete failed — Admin permission required.');
    }
  };

  const displayedInvites = useMemo(() => {
    const hasDemo = invites.some((i) => i.slug === DEMO_WEDDING_INVITE.slug);
    return hasDemo ? invites : [DEMO_WEDDING_INVITE, ...invites];
  }, [invites]);

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header Banner */}
      <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="font-headline text-title-lg text-light-on-surface flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#6B1A30]" />
            <span>Interactive Digital Wedding &amp; Event E-Invites Studio</span>
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Create book-style interactive web invitations with tap-to-open royal covers, pull-tassel
            date reveals, ceremony dress-code swatches, Google Maps, and live Guest RSVPs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSaveError(null);
              setSaveMessage(null);
              setEditing({
                ...DEMO_WEDDING_INVITE,
                slug: '',
                coupleTitle: '',
                brideName: '',
                groomName: '',
                monogram: '',
              });
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-light-primary/40 bg-light-surface-container-low text-light-primary text-xs font-semibold hover:bg-light-primary/10 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Start from Royal Template</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSaveError(null);
              setSaveMessage(null);
              setEditing(makeBlankInvite());
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#6B1A30] text-[#F3DFB4] text-xs font-semibold hover:opacity-95 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New E-Invite</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {loadError}
        </div>
      )}

      {/* Invites Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {loading && (
          <div className="col-span-full py-8 text-center text-xs text-light-on-surface-variant">
            Loading invitations…
          </div>
        )}
        {!loading &&
          displayedInvites.map((inv) => {
            const theme = WEDDING_INVITE_THEMES[inv.themeId] || WEDDING_INVITE_THEMES['royal-berry'];
            const isUnsavedDemo =
              inv.slug === DEMO_WEDDING_INVITE.slug &&
              !invites.some((i) => i.slug === DEMO_WEDDING_INVITE.slug);

            return (
              <article
                key={inv.slug}
                className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden flex flex-col justify-between shadow-xs"
              >
                <div>
                  <div className="relative h-40 overflow-hidden" style={{ backgroundColor: theme.coverBg }}>
                    {inv.coverPhotoUrl && (
                      <img
                        src={resolveSafeInviteImageUrl(inv.coverPhotoUrl)}
                        alt={inv.coupleTitle}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-full h-full object-cover object-top"
                      />
                    )}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent"
                    />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/70"
                        style={{ backgroundColor: theme.swatchHex }}
                        title={theme.label}
                      />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-black/50 backdrop-blur-xs px-2 py-0.5 rounded">
                        {isUnsavedDemo ? 'Built-in Demo' : inv.published ? 'Live' : 'Draft'}
                      </span>
                    </div>
                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      <h3 className="font-display text-lg font-bold leading-tight">
                        {inv.coupleTitle}
                      </h3>
                      <p className="text-[11px] opacity-85">
                        {inv.weddingDateDisplay} · {inv.functions.length} functions
                      </p>
                    </div>
                  </div>

                  <div className="p-4 space-y-1.5">
                    <p className="text-[11px] font-mono text-light-on-surface-variant truncate">
                      #/invite/{inv.slug}
                    </p>
                    <p className="text-xs text-light-on-surface-variant line-clamp-2">
                      {inv.venueName || 'Venue not specified yet'}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-3 border-t border-light-outline-variant/40 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openInstantPreview(inv)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-light-surface-container-low text-light-on-surface text-[11px] font-semibold hover:bg-light-surface-container cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Preview</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyLink(inv.slug)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-light-surface-container-low text-light-on-surface text-[11px] font-semibold hover:bg-light-surface-container cursor-pointer"
                  >
                    {copiedSlug === inv.slug ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-700" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>

                  <a
                    href={buildWhatsAppShareUrl(inv)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#25D366]/15 text-[#146C35] text-[11px] font-semibold hover:bg-[#25D366]/25"
                  >
                    <Share2 className="w-3 h-3" />
                    <span>WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => setRsvpInvite(inv)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-light-outline-variant/70 text-[11px] font-semibold text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                  >
                    <Users className="w-3 h-3" />
                    <span>RSVPs</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSaveError(null);
                      setSaveMessage(null);
                      setEditing(inv);
                    }}
                    className="ml-auto text-[11px] font-bold text-light-primary hover:underline cursor-pointer"
                  >
                    Edit
                  </button>

                  {!isUnsavedDemo && (
                    pendingDeleteSlug === inv.slug ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(inv.slug)}
                          className="text-[11px] font-bold text-rose-700 underline cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteSlug(null)}
                          className="text-[11px] text-light-on-surface-variant cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteSlug(inv.slug)}
                        aria-label={`Delete ${inv.coupleTitle}`}
                        className="text-light-on-surface-variant hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}
                </div>
              </article>
            );
          })}
      </div>

      {/* =====================================================
          RSVP TRACKER PANEL
          ===================================================== */}
      {rsvpInvite && (
        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-gutter-lg space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-headline text-title-md text-light-on-surface">
                Guest RSVPs — {rsvpInvite.coupleTitle}
              </h3>
              <p className="text-xs text-light-on-surface-variant font-mono">
                #/invite/{rsvpInvite.slug}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRsvpInvite(null)}
              className="p-1.5 rounded-full hover:bg-light-surface-container cursor-pointer"
              aria-label="Close RSVP panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Confirmed RSVPs', value: rsvpSummary.yes, tone: 'text-emerald-700' },
              { label: 'Total Confirmed Guests', value: rsvpSummary.totalGuests, tone: 'text-[#6B1A30]' },
              { label: 'Maybe', value: rsvpSummary.maybe, tone: 'text-amber-700' },
              { label: 'Regrets', value: rsvpSummary.no, tone: 'text-light-on-surface-variant' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/40 p-3"
              >
                <p className="text-[11px] text-light-on-surface-variant">{kpi.label}</p>
                <p className={`text-xl font-bold tabular-nums mt-0.5 ${kpi.tone}`}>{kpi.value}</p>
              </div>
            ))}
          </div>

          {rsvpsLoading ? (
            <p className="text-xs text-light-on-surface-variant py-4">Loading responses…</p>
          ) : rsvps.length === 0 ? (
            <p className="text-xs text-light-on-surface-variant py-4">
              No RSVPs submitted yet for this invitation.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-light-outline-variant/50 text-light-on-surface-variant">
                    <th className="py-2 pr-3 font-semibold">Guest</th>
                    <th className="py-2 pr-3 font-semibold">Phone</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 pr-3 font-semibold">Guests</th>
                    <th className="py-2 pr-3 font-semibold">Dietary</th>
                    <th className="py-2 font-semibold">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {rsvps.map((r) => (
                    <tr key={r.id} className="border-b border-light-outline-variant/30">
                      <td className="py-2 pr-3 font-semibold">{r.guestName}</td>
                      <td className="py-2 pr-3 font-mono">{r.phone || '—'}</td>
                      <td className="py-2 pr-3 capitalize">{r.attending}</td>
                      <td className="py-2 pr-3 tabular-nums">{r.guestCount}</td>
                      <td className="py-2 pr-3">{r.dietaryPref}</td>
                      <td className="py-2 text-light-on-surface-variant">{r.message || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* =====================================================
          INVITE CREATE / EDIT STUDIO
          ===================================================== */}
      {editing && (
        <form
          onSubmit={handleSaveInvite}
          className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/80 p-gutter-lg space-y-6 shadow-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant/40 pb-4">
            <div>
              <h3 className="font-headline text-title-md text-light-on-surface">
                {editing.slug ? `Edit E-Invite: ${editing.coupleTitle}` : 'Create New Interactive E-Invite'}
              </h3>
              <p className="text-xs text-light-on-surface-variant">
                Public link: <span className="font-mono">#/invite/{slugifyInviteCode(editing.slug || editing.coupleTitle || 'new-invite')}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openInstantPreview(editing)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#6B1A30] text-[#F3DFB4] text-xs font-semibold hover:opacity-95 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Live Draft</span>
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-light-outline-variant text-xs font-semibold hover:bg-light-surface-container-low cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close Editor</span>
              </button>
            </div>
          </div>

          {saveError && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800">
              {saveError}
            </div>
          )}
          {saveMessage && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
              <span>{saveMessage}</span>
              <button
                type="button"
                onClick={() => openInstantPreview(editing)}
                className="font-bold underline cursor-pointer"
              >
                Open Live Preview
              </button>
            </div>
          )}

          {/* Core Couple & Route */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold">Couple Title *</span>
              <input
                type="text"
                required
                value={editing.coupleTitle}
                onChange={(e) => setEditing({ ...editing, coupleTitle: e.target.value })}
                placeholder="e.g. Aarav & Ananya"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold">Bride Name</span>
              <input
                type="text"
                value={editing.brideName}
                onChange={(e) => setEditing({ ...editing, brideName: e.target.value })}
                placeholder="Ananya"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold">Groom Name</span>
              <input
                type="text"
                value={editing.groomName}
                onChange={(e) => setEditing({ ...editing, groomName: e.target.value })}
                placeholder="Aarav"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold">Monogram Crest</span>
              <input
                type="text"
                value={editing.monogram}
                onChange={(e) => setEditing({ ...editing, monogram: e.target.value })}
                placeholder="A & A"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold">URL Slug</span>
              <input
                type="text"
                value={editing.slug}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                placeholder="rohan-meera-wedding"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold">Hashtag</span>
              <input
                type="text"
                value={editing.hashtag || ''}
                onChange={(e) => setEditing({ ...editing, hashtag: e.target.value })}
                placeholder="#RohanKiMeera"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
          </div>

          {/* Theme Color Preset Selector */}
          <div className="space-y-2">
            <span className="text-[11px] font-semibold block">Default Theme Palette</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {(Object.keys(WEDDING_INVITE_THEMES) as WeddingInviteThemeId[]).map((tid) => {
                const t = WEDDING_INVITE_THEMES[tid];
                const active = editing.themeId === tid;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => setEditing({ ...editing, themeId: tid })}
                    className={`p-3 rounded-lg border text-left flex items-center gap-2.5 cursor-pointer transition-all ${
                      active
                        ? 'border-[#6B1A30] bg-[#FAF3EB] ring-1 ring-[#6B1A30]'
                        : 'border-light-outline-variant/60 bg-white hover:bg-light-surface-container-low'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-full shrink-0 border-2"
                      style={{ backgroundColor: t.coverBg, borderColor: t.accent }}
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold truncate">{t.label}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sacred Spiritual Blessing Emblem Selector */}
          <div className="space-y-2.5 border-t border-light-outline-variant/40 pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold block">
                Sacred Spiritual Blessing Emblem (Top of Cover &amp; Page)
              </span>
              <span className="text-[10px] text-light-on-surface-variant">
                Rendered in embossed gold-foil vector filigree
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {SACRED_EMBLEM_OPTIONS.map((opt) => {
                const currentEmblem: WeddingSpiritualEmblemId = editing.spiritualEmblem || 'ganesha';
                const active = currentEmblem === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEditing({ ...editing, spiritualEmblem: opt.id })}
                    className={`p-3 rounded-lg border text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      active
                        ? 'border-[#6B1A30] bg-[#FAF3EB] ring-1 ring-[#6B1A30]'
                        : 'border-light-outline-variant/60 bg-white hover:bg-light-surface-container-low'
                    }`}
                  >
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center border"
                      style={{
                        backgroundColor: opt.id === 'none' ? '#F8F4EE' : '#2B0912',
                        borderColor: active ? '#C59A4B' : 'rgba(197,154,75,0.45)',
                      }}
                    >
                      {opt.id === 'none' ? (
                        <X className="w-4 h-4 text-light-on-surface-variant" />
                      ) : (
                        <SacredEmblemIcon
                          emblemId={opt.id}
                          color="#DFB973"
                          sizeClass="w-8 h-8"
                        />
                      )}
                    </div>
                    <span className="text-[11px] font-bold leading-tight text-light-on-surface">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
            {(editing.spiritualEmblem || 'ganesha') !== 'none' && (
              <label className="space-y-1 block pt-1">
                <span className="text-[11px] font-semibold">
                  Optional Custom Blessing Line (overrides default subtitle)
                </span>
                <input
                  type="text"
                  value={editing.spiritualBlessingLine || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, spiritualBlessingLine: e.target.value })
                  }
                  placeholder={
                    SACRED_EMBLEM_OPTIONS.find(
                      (o) => o.id === (editing.spiritualEmblem || 'ganesha')
                    )?.secondaryLine || 'With Divine Blessings'
                  }
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                />
              </label>
            )}
          </div>

          {/* Story, Date & Venue */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold">Family Blessings Line</span>
              <input
                type="text"
                value={editing.familyLine}
                onChange={(e) => setEditing({ ...editing, familyLine: e.target.value })}
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold">Story Headline</span>
              <input
                type="text"
                value={editing.storyHeadline}
                onChange={(e) => setEditing({ ...editing, storyHeadline: e.target.value })}
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold">Main Wedding Date Display</span>
              <input
                type="text"
                value={editing.weddingDateDisplay}
                onChange={(e) => setEditing({ ...editing, weddingDateDisplay: e.target.value })}
                placeholder="28 November 2026"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold">Couple Story / Welcome Message</span>
              <textarea
                rows={2}
                value={editing.storyBody}
                onChange={(e) => setEditing({ ...editing, storyBody: e.target.value })}
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold">Day of Week</span>
              <input
                type="text"
                value={editing.weddingDayOfWeek}
                onChange={(e) => setEditing({ ...editing, weddingDayOfWeek: e.target.value })}
                placeholder="Saturday"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold">Muhurat / Timing</span>
              <input
                type="text"
                value={editing.muhuratTimeDisplay}
                onChange={(e) => setEditing({ ...editing, muhuratTimeDisplay: e.target.value })}
                placeholder="Shubh Muhurat · 6:30 PM onwards"
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold">Venue Name</span>
              <input
                type="text"
                value={editing.venueName}
                onChange={(e) => setEditing({ ...editing, venueName: e.target.value })}
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold">Google Maps URL</span>
              <input
                type="url"
                value={editing.googleMapsUrl}
                onChange={(e) => setEditing({ ...editing, googleMapsUrl: e.target.value })}
                placeholder="https://maps.google.com/..."
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold">Venue Full Address</span>
              <input
                type="text"
                value={editing.venueAddress}
                onChange={(e) => setEditing({ ...editing, venueAddress: e.target.value })}
                className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
              />
            </label>
          </div>

          {/* Cover & Gallery Photos */}
          <div className="space-y-3 border-t border-light-outline-variant/40 pt-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-light-on-surface-variant">
              Cover &amp; Pre-Wedding Gallery Photos
            </h4>
            <ImageUrlInputBar
              label="Cover Portrait Photo URL"
              initialValue={editing.coverPhotoUrl}
              onApply={(url) => setEditing({ ...editing, coverPhotoUrl: url })}
              compact
            />

            <ImageUrlInputBar
              label="Add Pre-Wedding Gallery Photo URL"
              clearOnApply
              onApply={(url) =>
                setEditing({
                  ...editing,
                  galleryPhotos: [
                    ...editing.galleryPhotos,
                    { id: `g-${Date.now().toString(36)}`, url, caption: '' },
                  ],
                })
              }
              compact
            />

            {editing.galleryPhotos.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {editing.galleryPhotos.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className="flex items-center gap-2 p-2 rounded-lg border border-light-outline-variant/60 bg-light-surface-container-low"
                  >
                    <img
                      src={resolveSafeInviteImageUrl(photo.url)}
                      alt={photo.caption || 'Gallery photo'}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.opacity = '0.25';
                      }}
                      className="w-12 h-12 rounded object-cover shrink-0 bg-black/10"
                    />
                    <input
                      type="text"
                      value={photo.caption || ''}
                      onChange={(e) => {
                        const next = [...editing.galleryPhotos];
                        next[idx] = { ...photo, caption: e.target.value };
                        setEditing({ ...editing, galleryPhotos: next });
                      }}
                      placeholder="Photo caption..."
                      className="flex-1 min-w-0 px-2 py-1 text-[11px] rounded border border-light-outline-variant bg-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          galleryPhotos: editing.galleryPhotos.filter((p) => p.id !== photo.id),
                        })
                      }
                      aria-label="Remove photo"
                      className="text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ambient Adaptive Hero Carousel (Images + MP4/YouTube Videos) */}
          <div className="space-y-3 border-t border-light-outline-variant/40 pt-4">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-light-on-surface-variant">
                Ambient Hero Media Carousel (Images + Video Loop)
              </h4>
              <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                Each slide softly shifts the Hero backdrop glow while keeping the royal invitation palette consistent. Images get slow Ken Burns zoom; videos autoplay muted with an unmute button.
              </p>
            </div>

            <div className="p-3.5 rounded-lg border border-light-outline-variant/60 bg-light-surface-container-low space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <select
                  value={newHeroType}
                  onChange={(e) => setNewHeroType(e.target.value as WeddingHeroMediaType)}
                  className="sm:col-span-2 px-2.5 py-2 rounded border border-light-outline-variant bg-white text-xs font-semibold"
                >
                  <option value="image">Image</option>
                  <option value="video">Video (MP4/YT)</option>
                </select>
                <input
                  type="url"
                  value={newHeroUrl}
                  onChange={(e) => {
                    const v = e.target.value;
                    setNewHeroUrl(v);
                    if (isLikelyVideoUrl(v)) setNewHeroType('video');
                  }}
                  placeholder="Paste Cloudinary/ImageKit image, MP4, or YouTube URL..."
                  className="sm:col-span-5 px-2.5 py-2 rounded border border-light-outline-variant bg-white text-xs"
                />
                <input
                  type="text"
                  value={newHeroCaption}
                  onChange={(e) => setNewHeroCaption(e.target.value)}
                  placeholder="Slide caption (optional)"
                  className="sm:col-span-3 px-2.5 py-2 rounded border border-light-outline-variant bg-white text-xs"
                />
                <select
                  value={newHeroTheme}
                  onChange={(e) => setNewHeroTheme(e.target.value as WeddingInviteThemeId | 'auto')}
                  className="sm:col-span-2 px-2.5 py-2 rounded border border-light-outline-variant bg-white text-xs"
                >
                  <option value="auto">Auto Palette</option>
                  {(Object.keys(WEDDING_INVITE_THEMES) as WeddingInviteThemeId[]).map((tid) => (
                    <option key={tid} value={tid}>
                      {WEDDING_INVITE_THEMES[tid].label.split('&')[0].trim()}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-light-on-surface-variant">
                  Leave empty or keep default slides to auto-cycle curated wedding frames.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const cleanUrl = newHeroUrl.trim();
                    if (!cleanUrl) return;
                    const detectedType: WeddingHeroMediaType =
                      newHeroType === 'video' || isLikelyVideoUrl(cleanUrl) ? 'video' : 'image';
                    setEditing({
                      ...editing,
                      heroMedia: [
                        ...(editing.heroMedia || []),
                        {
                          id: `hm-${Date.now().toString(36)}`,
                          url: cleanUrl,
                          mediaType: detectedType,
                          caption: newHeroCaption.trim(),
                          ambientThemeId: newHeroTheme,
                        },
                      ],
                    });
                    setNewHeroUrl('');
                    setNewHeroCaption('');
                    setNewHeroType('image');
                    setNewHeroTheme('auto');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#6B1A30] text-[#F3DFB4] text-[11px] font-semibold hover:opacity-95 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Hero Slide</span>
                </button>
              </div>
            </div>

            {(editing.heroMedia || []).length > 0 && (
              <div className="space-y-2">
                {(editing.heroMedia || []).map((slide, idx, arr) => (
                  <div
                    key={slide.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 p-2.5 rounded-lg border border-light-outline-variant/60 bg-white"
                  >
                    <div className="w-12 h-12 rounded overflow-hidden shrink-0 bg-black/10 flex items-center justify-center relative">
                      {slide.mediaType === 'video' ? (
                        <Film className="w-5 h-5 text-[#6B1A30]" />
                      ) : (
                        <img
                          src={resolveSafeInviteImageUrl(slide.url)}
                          alt={slide.caption || `Hero slide ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.style.opacity = '0.25';
                          }}
                          className="w-full h-full object-cover"
                        />
                      )}
                      <span className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[8px] font-bold uppercase text-center leading-tight py-0.5">
                        {slide.mediaType === 'video' ? 'VID' : 'IMG'}
                      </span>
                    </div>

                    <div className="flex-1 min-w-[160px] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={slide.caption || ''}
                        onChange={(e) => {
                          const next = [...(editing.heroMedia || [])];
                          next[idx] = { ...slide, caption: e.target.value };
                          setEditing({ ...editing, heroMedia: next });
                        }}
                        placeholder="Caption..."
                        className="px-2 py-1 text-[11px] rounded border border-light-outline-variant bg-white"
                      />
                      <select
                        value={slide.ambientThemeId || 'auto'}
                        onChange={(e) => {
                          const next = [...(editing.heroMedia || [])];
                          next[idx] = {
                            ...slide,
                            ambientThemeId: e.target.value as WeddingInviteThemeId | 'auto',
                          };
                          setEditing({ ...editing, heroMedia: next });
                        }}
                        className="px-2 py-1 text-[11px] rounded border border-light-outline-variant bg-white"
                      >
                        <option value="auto">Auto-sample Palette</option>
                        {(Object.keys(WEDDING_INVITE_THEMES) as WeddingInviteThemeId[]).map((tid) => (
                          <option key={tid} value={tid}>
                            {WEDDING_INVITE_THEMES[tid].label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1 ml-auto">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...arr];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          setEditing({ ...editing, heroMedia: next });
                        }}
                        aria-label="Move slide up"
                        className="p-1 rounded border border-light-outline-variant/60 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === arr.length - 1}
                        onClick={() => {
                          const next = [...arr];
                          [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                          setEditing({ ...editing, heroMedia: next });
                        }}
                        aria-label="Move slide down"
                        className="p-1 rounded border border-light-outline-variant/60 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            heroMedia: arr.filter((s) => s.id !== slide.id),
                          })
                        }
                        aria-label="Remove hero slide"
                        className="p-1 text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Authentic Indian Wedding Family Honour, Elders' Blessing & Cute Bal-Manuhar */}
          <div className="space-y-4 border-t border-light-outline-variant/40 pt-4">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-light-on-surface-variant flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#6B1A30]" />
                <span>Indian Wedding Family Honour, Blessings &amp; Bal-Manuhar</span>
              </h4>
              <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                Optional heartfelt sections displayed on the live interactive wedding invitation.
              </p>
            </div>

            {/* 1. In Loving Memory */}
            <div className="p-3.5 rounded-lg border border-light-outline-variant/60 bg-light-surface-container-low space-y-2.5">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.inLovingMemory?.enabled)}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      inLovingMemory: {
                        enabled: e.target.checked,
                        heading: editing.inLovingMemory?.heading || 'In Loving Memory',
                        subheading:
                          editing.inLovingMemory?.subheading || 'With Eternal Blessings From Above',
                        eldersText: editing.inLovingMemory?.eldersText || '',
                      },
                    })
                  }
                />
                <span>Show &ldquo;In Loving Memory&rdquo; (With Eternal Blessings From Above)</span>
              </label>

              {editing.inLovingMemory?.enabled && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={editing.inLovingMemory.heading || ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        inLovingMemory: { ...editing.inLovingMemory!, heading: e.target.value },
                      })
                    }
                    placeholder="In Loving Memory"
                    className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                  />
                  <input
                    type="text"
                    value={editing.inLovingMemory.subheading || ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        inLovingMemory: { ...editing.inLovingMemory!, subheading: e.target.value },
                      })
                    }
                    placeholder="With Eternal Blessings From Above"
                    className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                  />
                  <textarea
                    rows={2}
                    value={editing.inLovingMemory.eldersText || ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        inLovingMemory: { ...editing.inLovingMemory!, eldersText: e.target.value },
                      })
                    }
                    placeholder="One line per elder pair, e.g. Late Shri ... & Late Smt. ..."
                    className="sm:col-span-2 px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                  />
                </div>
              )}
            </div>

            {/* 2. Warm Family Welcome */}
            <div className="p-3.5 rounded-lg border border-light-outline-variant/60 bg-light-surface-container-low space-y-2.5">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.familyWelcome?.enabled)}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      familyWelcome: {
                        enabled: e.target.checked,
                        heading: editing.familyWelcome?.heading || 'Warm Family Welcome',
                        groomSideLabel:
                          editing.familyWelcome?.groomSideLabel ||
                          "Groom's Family & Special Relatives",
                        groomSideRelatives: editing.familyWelcome?.groomSideRelatives || '',
                        brideSideLabel:
                          editing.familyWelcome?.brideSideLabel ||
                          "Bride's Family & Special Relatives",
                        brideSideRelatives: editing.familyWelcome?.brideSideRelatives || '',
                      },
                    })
                  }
                />
                <span>Show &ldquo;Warm Family Welcome&rdquo; (With Warmest Regards &amp; Hospitality)</span>
              </label>

              {editing.familyWelcome?.enabled && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={editing.familyWelcome.groomSideLabel || ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        familyWelcome: {
                          ...editing.familyWelcome!,
                          groomSideLabel: e.target.value,
                        },
                      })
                    }
                    placeholder="Groom's Family & Special Relatives"
                    className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs font-semibold"
                  />
                  <input
                    type="text"
                    value={editing.familyWelcome.brideSideLabel || ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        familyWelcome: {
                          ...editing.familyWelcome!,
                          brideSideLabel: e.target.value,
                        },
                      })
                    }
                    placeholder="Bride's Family & Special Relatives"
                    className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs font-semibold"
                  />
                  <textarea
                    rows={3}
                    value={editing.familyWelcome.groomSideRelatives || ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        familyWelcome: {
                          ...editing.familyWelcome!,
                          groomSideRelatives: e.target.value,
                        },
                      })
                    }
                    placeholder="One line per relative/family (Chacha-Chachi, Mama-Mami, Tau-Tai...)"
                    className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                  />
                  <textarea
                    rows={3}
                    value={editing.familyWelcome.brideSideRelatives || ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        familyWelcome: {
                          ...editing.familyWelcome!,
                          brideSideRelatives: e.target.value,
                        },
                      })
                    }
                    placeholder="One line per relative/family (Bhaiya-Bhabhi, Bua-Fufaji...)"
                    className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                  />
                </div>
              )}
            </div>

            {/* 3. Cute Kids' Invitation (Little Hearts Invite) */}
            <div className="p-3.5 rounded-lg border border-light-outline-variant/60 bg-light-surface-container-low space-y-2.5">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.balManuhar?.enabled)}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      balManuhar: {
                        enabled: e.target.checked,
                        heading: editing.balManuhar?.heading || 'Little Hearts Invite',
                        kidsNames: editing.balManuhar?.kidsNames || '',
                        quote: editing.balManuhar?.quote || BAL_MANUHAR_PRESET_QUOTES[0],
                      },
                    })
                  }
                />
                <span>Show Cute Kids&apos; Invitation (&ldquo;Little Hearts Invite&rdquo;)</span>
              </label>

              {editing.balManuhar?.enabled && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={editing.balManuhar.heading || ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          balManuhar: { ...editing.balManuhar!, heading: e.target.value },
                        })
                      }
                      placeholder="Little Hearts Invite"
                      className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={editing.balManuhar.kidsNames || ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          balManuhar: { ...editing.balManuhar!, kidsNames: e.target.value },
                        })
                      }
                      placeholder="Kids' Names (e.g. Aarav, Myra & Riddhi)"
                      className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {BAL_MANUHAR_PRESET_QUOTES.map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            balManuhar: { ...editing.balManuhar!, quote: q },
                          })
                        }
                        className={`px-2.5 py-1 rounded-full border text-[10px] font-semibold cursor-pointer transition-colors ${
                          editing.balManuhar?.quote === q
                            ? 'bg-[#6B1A30] text-[#F3DFB4] border-[#6B1A30]'
                            : 'bg-white text-light-on-surface border-light-outline-variant hover:bg-[#FAF3EB]'
                        }`}
                      >
                        Preset {idx + 1}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={editing.balManuhar.quote || ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        balManuhar: { ...editing.balManuhar!, quote: e.target.value },
                      })
                    }
                    placeholder="Type a custom cute Hindi/Hinglish/English kid quote..."
                    className="w-full px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Dynamic Functions & Dress Codes */}
          <div className="space-y-3 border-t border-light-outline-variant/40 pt-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-light-on-surface-variant">
                Ceremonies &amp; Dress Codes ({editing.functions.length})
              </h4>
              <button
                type="button"
                onClick={() =>
                  setEditing({
                    ...editing,
                    functions: [...editing.functions, makeEmptyFunction()],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-light-primary hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Function</span>
              </button>
            </div>

            <div className="space-y-3">
              {editing.functions.map((fn, idx) => (
                <div
                  key={fn.id}
                  className="p-3.5 rounded-lg border border-light-outline-variant/60 bg-light-surface-container-low space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">
                      Function {idx + 1}: {fn.name || 'Untitled'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          functions: editing.functions.filter((f) => f.id !== fn.id),
                        })
                      }
                      className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={fn.name}
                      onChange={(e) => {
                        const next = [...editing.functions];
                        next[idx] = { ...fn, name: e.target.value };
                        setEditing({ ...editing, functions: next });
                      }}
                      placeholder="Function Name (e.g. Haldi)"
                      className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={fn.dateLabel}
                      onChange={(e) => {
                        const next = [...editing.functions];
                        next[idx] = { ...fn, dateLabel: e.target.value };
                        setEditing({ ...editing, functions: next });
                      }}
                      placeholder="Date (e.g. Friday, 27 Nov 2026)"
                      className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={fn.timeLabel}
                      onChange={(e) => {
                        const next = [...editing.functions];
                        next[idx] = { ...fn, timeLabel: e.target.value };
                        setEditing({ ...editing, functions: next });
                      }}
                      placeholder="Time (e.g. 10:30 AM – 1:00 PM)"
                      className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={fn.venueHall}
                      onChange={(e) => {
                        const next = [...editing.functions];
                        next[idx] = { ...fn, venueHall: e.target.value };
                        setEditing({ ...editing, functions: next });
                      }}
                      placeholder="Venue Hall / Lawn"
                      className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={fn.dressCode}
                      onChange={(e) => {
                        const next = [...editing.functions];
                        next[idx] = { ...fn, dressCode: e.target.value };
                        setEditing({ ...editing, functions: next });
                      }}
                      placeholder="Dress Code Label"
                      className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs sm:col-span-2"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Royal Wedding Feast & Hospitality Menu Editor */}
          <div className="space-y-3 border-t border-light-outline-variant/40 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-light-on-surface-variant flex items-center gap-1.5">
                  <Utensils className="w-3.5 h-3.5 text-[#991B1B]" />
                  <span>Royal Wedding Feast Menu ({(editing.feastMenu ?? DEFAULT_ROYAL_FEAST_MENU).length} Categories)</span>
                </h4>
                <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                  Opens when guests tap the floating crimson One More Scoop emblem inside the invitation.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      feastMenu: DEFAULT_ROYAL_FEAST_MENU.map((cat) => ({
                        ...cat,
                        items: cat.items.map((item) => ({ ...item })),
                      })),
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-light-outline-variant bg-white text-[11px] font-semibold hover:bg-light-surface-container-low cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 text-[#991B1B]" />
                  <span>Load Royal Default Menu</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const base = editing.feastMenu ?? DEFAULT_ROYAL_FEAST_MENU.map((cat) => ({
                      ...cat,
                      items: cat.items.map((item) => ({ ...item })),
                    }));
                    setEditing({
                      ...editing,
                      feastMenu: [
                        ...base,
                        {
                          id: `cat-${Date.now().toString(36)}`,
                          title: 'New Menu Category',
                          subtitle: '',
                          items: [],
                        },
                      ],
                    });
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-light-primary hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Category</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {(editing.feastMenu ?? DEFAULT_ROYAL_FEAST_MENU).map((cat, cIdx, allCats) => {
                const cloneMenu = () =>
                  allCats.map((c) => ({ ...c, items: c.items.map((i) => ({ ...i })) }));
                return (
                  <div
                    key={cat.id}
                    className="p-3.5 rounded-lg border border-light-outline-variant/60 bg-light-surface-container-low space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={cat.title}
                        onChange={(e) => {
                          const next = cloneMenu();
                          next[cIdx].title = e.target.value;
                          setEditing({ ...editing, feastMenu: next });
                        }}
                        placeholder="Category Title (e.g. Royal Main Course)"
                        className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs font-bold"
                      />
                      <input
                        type="text"
                        value={cat.subtitle || ''}
                        onChange={(e) => {
                          const next = cloneMenu();
                          next[cIdx].subtitle = e.target.value;
                          setEditing({ ...editing, feastMenu: next });
                        }}
                        placeholder="Optional subtitle"
                        className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = cloneMenu().filter((c) => c.id !== cat.id);
                          setEditing({ ...editing, feastMenu: next });
                        }}
                        className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                      >
                        Remove Category
                      </button>
                    </div>

                    <div className="space-y-2">
                      {cat.items.map((item, iIdx) => (
                        <div
                          key={item.id}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded border border-light-outline-variant/50"
                        >
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => {
                              const next = cloneMenu();
                              next[cIdx].items[iIdx].name = e.target.value;
                              setEditing({ ...editing, feastMenu: next });
                            }}
                            placeholder="Dish Name"
                            className="sm:col-span-4 px-2 py-1 rounded border border-light-outline-variant text-xs font-semibold"
                          />
                          <input
                            type="text"
                            value={item.description || ''}
                            onChange={(e) => {
                              const next = cloneMenu();
                              next[cIdx].items[iIdx].description = e.target.value;
                              setEditing({ ...editing, feastMenu: next });
                            }}
                            placeholder="Short description / serving note"
                            className="sm:col-span-5 px-2 py-1 rounded border border-light-outline-variant text-xs"
                          />
                          <select
                            value={item.dietary || 'Pure Veg'}
                            onChange={(e) => {
                              const next = cloneMenu();
                              next[cIdx].items[iIdx].dietary = e.target.value as WeddingFeastDietaryTag;
                              setEditing({ ...editing, feastMenu: next });
                            }}
                            className="sm:col-span-2 px-2 py-1 rounded border border-light-outline-variant bg-white text-[11px] font-semibold"
                          >
                            {DIETARY_TAG_OPTIONS.map((tag) => (
                              <option key={tag} value={tag}>
                                {tag}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              const next = cloneMenu();
                              next[cIdx].items = next[cIdx].items.filter((i) => i.id !== item.id);
                              setEditing({ ...editing, feastMenu: next });
                            }}
                            aria-label={`Remove ${item.name || 'dish'}`}
                            className="sm:col-span-1 flex justify-end sm:justify-center p-1 text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          const next = cloneMenu();
                          next[cIdx].items.push({
                            id: `dish-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`,
                            name: '',
                            description: '',
                            dietary: 'Pure Veg',
                          });
                          setEditing({ ...editing, feastMenu: next });
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B1A30] hover:underline cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Dish to {cat.title || 'Category'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-outline-variant/40">
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={editing.published}
                onChange={(e) => setEditing({ ...editing, published: e.target.checked })}
              />
              <span>Published &amp; Shareable</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-full border border-light-outline-variant text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-full bg-[#6B1A30] text-[#F3DFB4] text-xs font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving…' : 'Save E-Invite'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Instant In-App Fullscreen Live Preview Portal (Zero 403, Zero Firestore Read) */}
      {previewInvite && (
        <div
          className="fixed inset-0 z-[9999] overflow-y-auto bg-[#2A0B14]"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewInvite.coupleTitle}`}
        >
          <WeddingInviteScreen
            slug={previewInvite.slug}
            initialInvite={previewInvite}
            isAdminPreview
            onClosePreview={() => setPreviewInvite(null)}
          />
        </div>
      )}
    </div>
  );
};
