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

let activeScrollLocks = 0;

function clearScrollLockStyles(): void {
  if (typeof document === 'undefined') return;
  document.body.style.overflow = '';
  document.documentElement.style.overflow = '';
  document.body.style.pointerEvents = '';
}

function applyScrollLockStyles(): void {
  if (typeof document === 'undefined') return;
  document.body.style.overflow = 'hidden';
  document.documentElement.style.overflow = 'hidden';
}

/**
 * Acquires one reference-counted body scroll lock and returns an idempotent release function.
 * Prevents overlapping modals/drawers from saving 'hidden' and deadlocking page scrolling.
 */
export function acquireBodyScrollLock(): () => void {
  if (typeof document === 'undefined') return () => {};
  activeScrollLocks += 1;
  applyScrollLockStyles();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeScrollLocks = Math.max(0, activeScrollLocks - 1);
    if (activeScrollLocks === 0) {
      clearScrollLockStyles();
    }
  };
}

/**
 * Forces all tracked scroll locks to reset and guarantees body/html scroll & pointer-events are restored.
 * Used by the global safety watchdog when no modal or fullscreen overlay remains mounted.
 */
export function forceUnlockBodyScroll(): void {
  activeScrollLocks = 0;
  clearScrollLockStyles();
}

/**
 * Locks background page scroll while a full-viewport reader portal or modal is open
 * and cleanly releases its reference-counted lock on unmount or when disabled.
 */
export function useBodyScrollLock(enabled = true): void {
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    return acquireBodyScrollLock();
  }, [enabled]);
}
