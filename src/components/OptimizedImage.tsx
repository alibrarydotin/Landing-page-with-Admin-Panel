import React, { useState } from 'react';

interface OptimizedImageProps {
  src?: string;
  alt: string;
  className?: string;
  priority?: boolean;
  fallbackTitle?: string;
  fallbackSubtitle?: string;
}

/**
 * High-speed editorial image component with async decoding, lazy-loading for below-the-fold
 * frames, smooth opacity reveal, and a clean fallback container so no broken image frame ever shows.
 */
export function OptimizedImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  priority = false,
  fallbackTitle,
  fallbackSubtitle,
}: OptimizedImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const cleanSrc = src?.trim() || '';
  if (!cleanSrc || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#F4EBE1] via-[#EFE5D9] to-[#E6D6C7] text-[#411902]"
      >
        <span className="font-display text-lg font-semibold leading-snug">
          {fallbackTitle || alt}
        </span>
        {fallbackSubtitle && (
          <span className="text-xs text-[#52443D] mt-1">{fallbackSubtitle}</span>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#EDE5DC]">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#F3ECE3] via-[#EAE0D5] to-[#F3ECE3]"
        />
      )}
      <img
        src={cleanSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`${className} transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
