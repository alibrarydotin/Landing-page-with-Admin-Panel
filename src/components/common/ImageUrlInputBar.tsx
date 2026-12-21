import React, { useEffect, useState } from 'react';
import { CentralMediaUploadDrawer } from '../media/CentralMediaUploadDrawer';
import {
  validateExternalMediaUrl,
  type MediaUrlKind,
} from '../../utils/mediaUrlValidator';

interface ImageUrlInputBarProps {
  onApply: (url: string, providerLabel: string) => void;
  kind?: MediaUrlKind;
  label?: string;
  placeholder?: string;
  buttonLabel?: string;
  initialValue?: string;
  clearOnApply?: boolean;
  onError?: (message: string) => void;
  compact?: boolean;
  className?: string;
  showLibraryButton?: boolean;
}

export const ImageUrlInputBar: React.FC<ImageUrlInputBarProps> = ({
  onApply,
  kind = 'image',
  label,
  placeholder,
  buttonLabel = 'Use URL',
  initialValue = '',
  clearOnApply = false,
  onError,
  compact = false,
  className = '',
  showLibraryButton = true,
}) => {
  const [draft, setDraft] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);
  const [appliedLabel, setAppliedLabel] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);

  useEffect(() => {
    setDraft(initialValue);
  }, [initialValue]);

  const resolvedPlaceholder =
    placeholder ??
    (kind === 'video'
      ? 'https://... (.mp4 / .webm · Cloudinary / R2 / ImageKit)'
      : 'https://... (Cloudinary, R2, ImageKit, ImgBB or /images/...)');

  const handleApply = () => {
    const result = validateExternalMediaUrl(draft, kind);
    if (!result.ok) {
      setError(result.error);
      setAppliedLabel(null);
      onError?.(result.error);
      return;
    }
    setError(null);
    setAppliedLabel(result.providerLabel);
    onApply(result.url, result.providerLabel);
    if (clearOnApply) {
      setDraft('');
    }
  };

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {label && (
        <span className="font-label text-[11px] font-semibold text-light-on-surface-variant">
          {label}
        </span>
      )}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
        <div className="relative flex-1 min-w-[180px]">
          <input
            type="url"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (error) setError(null);
              if (appliedLabel) setAppliedLabel(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleApply();
              }
            }}
            placeholder={resolvedPlaceholder}
            aria-label={label || (kind === 'video' ? 'Direct video URL' : 'External image URL')}
            className={`w-full rounded-md border bg-white text-light-on-surface placeholder:text-light-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-light-primary/25 ${
              error
                ? 'border-light-error'
                : 'border-light-outline-variant'
            } ${compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'}`}
          />
        </div>
        <button
          type="button"
          onClick={handleApply}
          className={`shrink-0 rounded-md bg-light-primary text-light-on-primary font-label font-semibold hover:bg-light-primary-container transition-colors cursor-pointer whitespace-nowrap ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          {buttonLabel}
        </button>
        {showLibraryButton && (
          <button
            type="button"
            onClick={() => setLibraryOpen(true)}
            title="Pick from Central Cloud Media Library"
            className={`shrink-0 inline-flex items-center gap-1 rounded-md border border-light-outline-variant bg-[#fffaf4] text-light-on-surface font-label font-semibold hover:border-light-primary hover:text-light-primary transition-colors cursor-pointer whitespace-nowrap ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">perm_media</span>
            <span>Library</span>
          </button>
        )}
      </div>
      {error ? (
        <p className="text-[11px] text-light-error leading-snug">{error}</p>
      ) : appliedLabel ? (
        <p className="text-[10px] text-success font-medium leading-snug">
          Applied from {appliedLabel} (0 Firebase storage)
        </p>
      ) : (
        <p className="text-[10px] text-light-on-surface-variant leading-snug">
          {kind === 'video'
            ? 'Direct .mp4 / .webm URL only · Google Drive & YouTube page links blocked'
            : 'Cloudinary, Cloudflare R2, ImageKit, ImgBB, GitHub/Vercel · Google Drive blocked'}
        </p>
      )}

      {showLibraryButton && (
        <CentralMediaUploadDrawer
          open={libraryOpen}
          onClose={() => setLibraryOpen(false)}
          kindFilter={kind === 'video' ? 'video' : 'image'}
          onSelectUrl={(url, rec) => {
            setDraft(url);
            setError(null);
            setAppliedLabel(`Media Library (${rec.provider})`);
            onApply(url, `Media Library (${rec.provider})`);
            if (clearOnApply) setDraft('');
          }}
        />
      )}
    </div>
  );
};
