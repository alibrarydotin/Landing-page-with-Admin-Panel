import { ComponentType, lazy, LazyExoticComponent } from 'react';

const CHUNK_RELOAD_STORAGE_KEY = 'oms_chunk_reload_attempted';

const CHUNK_ERROR_PATTERNS = [
  'failed to fetch dynamically imported module',
  'importing a module script failed',
  'error loading dynamically imported module',
  'loading chunk',
  'loading css chunk',
  'unable to preload css',
  'chunkloaderror',
];

function extractErrorText(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) {
    return `${error.name || ''} ${error.message || ''}`.trim();
  }
  if (typeof error === 'object') {
    const record = error as { name?: unknown; message?: unknown };
    return `${typeof record.name === 'string' ? record.name : ''} ${
      typeof record.message === 'string' ? record.message : ''
    }`.trim();
  }
  return '';
}

export function isChunkLoadError(error: unknown): boolean {
  const text = extractErrorText(error).toLowerCase();
  if (!text) return false;
  return CHUNK_ERROR_PATTERNS.some((pattern) => text.includes(pattern));
}

export function hasAttemptedChunkReload(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}

export function clearChunkReloadFlag(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
}

/**
 * Triggers a one-time silent page reload when a stale chunk error is hit
 * after a new deployment. Guarded with sessionStorage to prevent reload loops.
 * Returns true if a reload was initiated.
 */
export function tryRecoverFromChunkError(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) === '1') {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, '1');
  } catch {
    // Without sessionStorage we cannot safely guard against infinite reload loops
    return false;
  }
  window.location.reload();
  return true;
}

/**
 * Drop-in wrapper around React.lazy() that silently reloads once on stale
 * chunk/module fetch errors instead of showing the "Module Unavailable" screen.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await factory();
    } catch (error) {
      if (isChunkLoadError(error) && tryRecoverFromChunkError()) {
        // Keep Suspense fallback mounted while the browser reloads cleanly
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}

/**
 * Attaches global listeners for Vite preload failures and unhandled dynamic
 * import rejections so chunk errors outside React.lazy also self-recover.
 */
export function installGlobalChunkErrorHandlers(): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleVitePreloadError = (event: Event) => {
    const payload = (event as CustomEvent<unknown> & { payload?: unknown }).payload ?? event;
    if (isChunkLoadError(payload) || event.type === 'vite:preloadError') {
      if (tryRecoverFromChunkError()) {
        event.preventDefault();
      }
    }
  };

  const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    if (isChunkLoadError(event.reason) && tryRecoverFromChunkError()) {
      event.preventDefault();
    }
  };

  window.addEventListener('vite:preloadError', handleVitePreloadError);
  window.addEventListener('unhandledrejection', handleUnhandledRejection);

  return () => {
    window.removeEventListener('vite:preloadError', handleVitePreloadError);
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
  };
}
