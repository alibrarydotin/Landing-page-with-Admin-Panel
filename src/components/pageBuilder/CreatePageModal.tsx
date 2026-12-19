import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Sparkles, X } from 'lucide-react';
import { MasterCataloguePageDoc, MasterInteractionMode, MasterPageType } from '../../types/oms';

export interface CreatePageFormValues {
  title: string;
  subtitle: string;
  buttonLabel: string;
  pageCode: string;
  categoryLabel: string;
  slug: string;
  pageType: MasterPageType;
  defaultInteractionMode: MasterInteractionMode;
  starterCategoryName: string;
  publishImmediately: boolean;
  showInAdminSidebar: boolean;
  showInStorefrontNav: boolean;
}

interface CreatePageModalProps {
  open: boolean;
  existingPages: MasterCataloguePageDoc[];
  onClose: () => void;
  onSubmit: (values: CreatePageFormValues) => Promise<void>;
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function norm(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function suggestNextPageCode(existingPages: MasterCataloguePageDoc[]): string {
  const used = new Set(existingPages.map((p) => p.pageCode.trim().toUpperCase()));
  for (let i = 65; i <= 90; i++) {
    const ch = String.fromCharCode(i);
    if (!used.has(ch)) return ch;
  }
  let n = existingPages.length + 1;
  while (used.has(`P${n}`)) n++;
  return `P${n}`;
}

function suggestButtonLabel(title: string): string {
  const cleaned = title.trim();
  if (!cleaned) return '';
  if (cleaned.length <= 20) return cleaned;
  const words = cleaned.split(/\s+/);
  let out = '';
  for (const w of words) {
    if ((out + ' ' + w).trim().length > 20) break;
    out = (out + ' ' + w).trim();
  }
  return out || cleaned.slice(0, 20);
}

export const CreatePageModal: React.FC<CreatePageModalProps> = ({
  open,
  existingPages,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('Curated luxury event offerings & custom packages.');
  const [buttonLabel, setButtonLabel] = useState('');
  const [buttonEdited, setButtonEdited] = useState(false);
  const [pageCode, setPageCode] = useState('');
  const [categoryLabel, setCategoryLabel] = useState('Custom Event Catalogue');
  const [defaultInteractionMode, setDefaultInteractionMode] =
    useState<MasterInteractionMode>('event_enquiry');
  const [starterCategoryName, setStarterCategoryName] = useState('Signature Offerings');
  const [publishImmediately, setPublishImmediately] = useState(false);
  const [showInAdminSidebar, setShowInAdminSidebar] = useState(true);
  const [showInStorefrontNav, setShowInStorefrontNav] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle('');
      setSubtitle('Curated luxury event offerings & custom packages.');
      setButtonLabel('');
      setButtonEdited(false);
      setPageCode(suggestNextPageCode(existingPages));
      setCategoryLabel('Custom Event Catalogue');
      setDefaultInteractionMode('event_enquiry');
      setStarterCategoryName('Signature Offerings');
      setPublishImmediately(false);
      setShowInAdminSidebar(true);
      setShowInStorefrontNav(false);
      setSubmitting(false);
    }
  }, [open, existingPages]);

  const computedSlug = useMemo(() => slugify(title), [title]);
  const effectiveButtonLabel = buttonEdited ? buttonLabel : suggestButtonLabel(title);

  const duplicateTitle = useMemo(() => {
    const key = norm(title);
    if (!key) return null;
    return existingPages.find((p) => norm(p.title) === key) || null;
  }, [existingPages, title]);

  const duplicateSlug = useMemo(() => {
    if (!computedSlug) return null;
    return existingPages.find((p) => norm(p.slug) === computedSlug) || null;
  }, [existingPages, computedSlug]);

  const duplicateButton = useMemo(() => {
    const key = norm(effectiveButtonLabel);
    if (!key) return null;
    return existingPages.find((p) => norm(p.buttonLabel || p.title) === key) || null;
  }, [existingPages, effectiveButtonLabel]);

  const duplicateCode = useMemo(() => {
    const key = pageCode.trim().toUpperCase();
    if (!key) return null;
    return existingPages.find((p) => p.pageCode.trim().toUpperCase() === key) || null;
  }, [existingPages, pageCode]);

  const hasError = Boolean(
    !title.trim() ||
      !computedSlug ||
      !effectiveButtonLabel.trim() ||
      !pageCode.trim() ||
      duplicateTitle ||
      duplicateSlug ||
      duplicateButton ||
      duplicateCode
  );

  if (!open) return null;

  const pageType: MasterPageType =
    defaultInteractionMode === 'direct_purchase'
      ? 'retail_menu'
      : defaultInteractionMode === 'both'
        ? 'hybrid_showcase'
        : 'event_service';

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasError || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        subtitle: subtitle.trim() || 'Curated luxury event offerings & custom packages.',
        buttonLabel: effectiveButtonLabel.trim(),
        pageCode: pageCode.trim().toUpperCase(),
        categoryLabel: categoryLabel.trim() || 'Custom Event Catalogue',
        slug: computedSlug,
        pageType,
        defaultInteractionMode,
        starterCategoryName: starterCategoryName.trim() || 'Signature Offerings',
        publishImmediately,
        showInAdminSidebar,
        showInStorefrontNav,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-page-modal-title"
    >
      <form
        onSubmit={handleConfirm}
        className="w-full max-w-lg rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#FFF8F0] border-b border-[#D7C2B9] flex items-start justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#A5374F] block">
              Simple Page Setup
            </span>
            <h2
              id="create-page-modal-title"
              className="font-headline text-lg font-bold text-[#411902]"
            >
              Create New Catalogue Page
            </h2>
            <p className="text-xs text-light-on-surface-variant mt-0.5">
              Duplicate names, sidebar buttons, and page codes are blocked automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#411902] hover:bg-[#411902]/10 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Page Name */}
          <div>
            <label className="block text-xs font-semibold text-[#411902] mb-1">
              Page Name *
            </label>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Drone Videography & Reels"
              className={`w-full px-3 py-2 rounded-lg border text-sm bg-white focus:outline-none focus:ring-2 ${
                duplicateTitle || duplicateSlug
                  ? 'border-rose-400 focus:ring-rose-200'
                  : 'border-[#D7C2B9] focus:ring-[#411902]/20'
              }`}
            />
            {duplicateTitle ? (
              <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-700">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                A page named "{duplicateTitle.title}" already exists (Code {duplicateTitle.pageCode}).
              </p>
            ) : duplicateSlug ? (
              <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-700">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                URL slug "{computedSlug}" is already used by "{duplicateSlug.title}".
              </p>
            ) : (
              computedSlug && (
                <p className="mt-1 flex items-center gap-1 text-[11px] text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Unique page URL: <span className="font-mono">/services/{computedSlug}</span>
                </p>
              )
            )}
          </div>

          {/* Button Name & Short Code */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#411902] mb-1">
                Sidebar Button Name *
              </label>
              <input
                type="text"
                value={effectiveButtonLabel}
                onChange={(e) => {
                  setButtonEdited(true);
                  setButtonLabel(e.target.value);
                }}
                placeholder="e.g. Drone & Reels"
                className={`w-full px-3 py-2 rounded-lg border text-xs bg-white focus:outline-none focus:ring-2 ${
                  duplicateButton
                    ? 'border-rose-400 focus:ring-rose-200'
                    : 'border-[#D7C2B9] focus:ring-[#411902]/20'
                }`}
              />
              {duplicateButton ? (
                <p className="mt-1 text-[11px] text-rose-700">
                  Already used on "{duplicateButton.title}".
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-light-on-surface-variant">
                  Short label shown in the left menu &amp; website header.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#411902] mb-1">
                Short Code *
              </label>
              <input
                type="text"
                maxLength={6}
                value={pageCode}
                onChange={(e) => setPageCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                className={`w-full px-3 py-2 rounded-lg border text-xs font-mono font-bold bg-white focus:outline-none focus:ring-2 ${
                  duplicateCode
                    ? 'border-rose-400 focus:ring-rose-200'
                    : 'border-[#D7C2B9] focus:ring-[#411902]/20'
                }`}
              />
              {duplicateCode ? (
                <p className="mt-1 text-[11px] text-rose-700">
                  Used by {duplicateCode.title.slice(0, 14)}…
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-light-on-surface-variant">Auto-picked</p>
              )}
            </div>
          </div>

          {/* Group & First Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#411902] mb-1">
                Business Group
              </label>
              <input
                type="text"
                value={categoryLabel}
                onChange={(e) => setCategoryLabel(e.target.value)}
                placeholder="e.g. Media & Entertainment"
                className="w-full px-3 py-1.5 rounded-lg border border-[#D7C2B9] text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#411902] mb-1">
                First Category Inside Page
              </label>
              <input
                type="text"
                value={starterCategoryName}
                onChange={(e) => setStarterCategoryName(e.target.value)}
                placeholder="e.g. Wedding Drone Packages"
                className="w-full px-3 py-1.5 rounded-lg border border-[#D7C2B9] text-xs bg-white"
              />
            </div>
          </div>

          {/* Customer Action */}
          <div>
            <label className="block text-xs font-semibold text-[#411902] mb-1.5">
              What should customers do on this page?
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'event_enquiry', label: 'Event Quote', hint: 'Bookings & services' },
                  { id: 'direct_purchase', label: 'Order Cart', hint: 'Ready items & cakes' },
                  { id: 'both', label: 'Both', hint: 'Quote + Cart' },
                ] as const
              ).map((opt) => {
                const active = defaultInteractionMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDefaultInteractionMode(opt.id)}
                    className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                      active
                        ? 'border-[#411902] bg-[#FFF8F0] text-[#411902]'
                        : 'border-[#D7C2B9] bg-white text-light-on-surface-variant hover:bg-[#FFF8F0]/50'
                    }`}
                  >
                    <span className="block text-xs font-bold">{opt.label}</span>
                    <span className="block text-[10px] opacity-80">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Short Tagline */}
          <div>
            <label className="block text-xs font-semibold text-[#411902] mb-1">
              Short Tagline
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-[#D7C2B9] text-xs bg-white"
            />
          </div>

          {/* Visibility Toggles */}
          <div className="rounded-xl border border-[#D7C2B9]/80 bg-[#FFF8F0] p-3 space-y-2">
            <label className="flex items-center justify-between text-xs font-medium text-[#411902] cursor-pointer">
              <span>Publish immediately (make visible to customers)</span>
              <input
                type="checkbox"
                checked={publishImmediately}
                onChange={(e) => setPublishImmediately(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between text-xs font-medium text-[#411902] cursor-pointer">
              <span>Show shortcut in Admin Sidebar</span>
              <input
                type="checkbox"
                checked={showInAdminSidebar}
                onChange={(e) => setShowInAdminSidebar(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between text-xs font-medium text-[#411902] cursor-pointer">
              <span>Feature at Top of Catalogue page (Featured Spotlight)</span>
              <input
                type="checkbox"
                checked={showInStorefrontNav}
                onChange={(e) => setShowInStorefrontNav(e.target.checked)}
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#FFF8F0] border-t border-[#D7C2B9] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-semibold text-[#411902] hover:bg-[#FFF8F0] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={hasError || submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#411902] text-white text-xs font-semibold hover:bg-[#5B2606] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {submitting ? 'Creating...' : 'Create Page'}
          </button>
        </div>
      </form>
    </div>
  );
};
