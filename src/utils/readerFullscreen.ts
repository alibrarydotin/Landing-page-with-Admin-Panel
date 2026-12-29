import { useEffect } from 'react';

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

/**
 * Returns the active fullscreen element across standard and WebKit/Safari engines.
 */
export function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

/**
 * Requests native browser fullscreen with WebKit fallback.
 * Silently resolves to false when blocked (e.g., direct URL load without user gesture or sandboxed iframe).
 */
export async function requestElementFullscreen(el: HTMLElement | null): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const target = (el ?? document.documentElement) as FullscreenElement | null;
  if (!target) return false;
  if (getFullscreenElement()) return true;

  try {
    if (typeof target.requestFullscreen === 'function') {
      await target.requestFullscreen();
      return Boolean(getFullscreenElement());
    }
    if (typeof target.webkitRequestFullscreen === 'function') {
      await target.webkitRequestFullscreen();
      return Boolean(getFullscreenElement());
    }
  } catch {
    // Gracefully stay in edge-to-edge 100dvh viewport mode if blocked by browser policy
  }
  return false;
}

/**
 * Safely exits native browser fullscreen if currently active.
 */
export async function exitDocumentFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  if (!getFullscreenElement()) return;

  const doc = document as FullscreenDocument;
  try {
    if (typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore exit errors inside restricted frames
  }
}

/**
 * Locks background page scroll while a full-viewport reader portal is open
 * and cleanly restores the previous overflow value on unmount.
 */
export function useBodyScrollLock(): void {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);
}
