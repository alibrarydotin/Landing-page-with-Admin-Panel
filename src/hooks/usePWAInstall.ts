import { useCallback, useEffect, useState } from 'react';
import { applyServiceWorkerUpdate, subscribePWAUpdate } from '../utils/pwaManager';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __deferredInstallPrompt?: BeforeInstallPromptEvent | null;
    __omsAppInstalled?: boolean;
  }
}

export type NativeInstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

export const APP_DOWNLOAD_CARD_ID = 'oms-home-app-download';
export const APP_DOWNLOAD_HIGHLIGHT_EVENT = 'oms:highlight-app-download';

/**
 * Smoothly scrolls to the Home Page "Download One More Scoop App" showcase card
 * and triggers a 1.5s warm golden/crimson ring pulse highlight.
 */
export function scrollAndHighlightAppDownloadCard(onNavigateHome?: () => void) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const triggerOnEl = (el: HTMLElement) => {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.dispatchEvent(new Event(APP_DOWNLOAD_HIGHLIGHT_EVENT));
  };

  const existing = document.getElementById(APP_DOWNLOAD_CARD_ID);
  if (existing) {
    triggerOnEl(existing);
    return;
  }

  // If currently on another storefront tab, switch to Home and wait for mount
  onNavigateHome?.();
  let attempts = 0;
  const maxAttempts = 20;
  const poll = () => {
    const target = document.getElementById(APP_DOWNLOAD_CARD_ID);
    if (target) {
      triggerOnEl(target);
      return;
    }
    attempts += 1;
    if (attempts < maxAttempts) {
      window.setTimeout(poll, 50);
    }
  };
  window.setTimeout(poll, 50);
}

const DISMISS_KEY = 'oms_pwa_install_dismissed_v1';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): { isIOS: boolean; isSafari: boolean } {
  if (typeof window === 'undefined') return { isIOS: false, isSafari: false };
  const ua = window.navigator.userAgent;
  const lower = ua.toLowerCase();
  const isIPhoneIPad = /iphone|ipad|ipod/.test(lower);
  const isIPadDesktopUA =
    /macintosh/.test(lower) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
  const isIOS = isIPhoneIPad || isIPadDesktopUA;
  const isSafari = isIOS && /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
  return { isIOS, isSafari };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.__deferredInstallPrompt ?? null;
  });
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return detectStandalone() || Boolean(window.__omsAppInstalled);
  });
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [{ isIOS, isSafari }] = useState(() => detectIOS());

  useEffect(() => {
    setIsInstalled(detectStandalone() || Boolean(window.__omsAppInstalled));
    if (window.__deferredInstallPrompt) {
      setDeferredPrompt(window.__deferredInstallPrompt);
    }

    const mql = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () =>
      setIsInstalled(detectStandalone() || Boolean(window.__omsAppInstalled));
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', handleDisplayChange);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__deferredInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleGlobalPromptCaptured = () => {
      setDeferredPrompt(window.__deferredInstallPrompt ?? null);
    };

    const handleAppInstalled = () => {
      window.__omsAppInstalled = true;
      window.__deferredInstallPrompt = null;
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('oms:beforeinstallprompt', handleGlobalPromptCaptured);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('oms:appinstalled', handleAppInstalled);

    return () => {
      if (typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', handleDisplayChange);
      }
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('oms:beforeinstallprompt', handleGlobalPromptCaptured);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('oms:appinstalled', handleAppInstalled);
    };
  }, []);

  const triggerNativeInstall = useCallback(async (): Promise<NativeInstallOutcome> => {
    const promptEvent = window.__deferredInstallPrompt || deferredPrompt;
    if (!promptEvent) return 'unavailable';
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      // Clear consumed one-shot event regardless of outcome per spec
      window.__deferredInstallPrompt = null;
      setDeferredPrompt(null);
      if (outcome === 'accepted') {
        window.__omsAppInstalled = true;
        setIsInstalled(true);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      window.__deferredInstallPrompt = null;
      setDeferredPrompt(null);
      return 'unavailable';
    }
  }, [deferredPrompt]);

  const install = useCallback(async () => {
    const result = await triggerNativeInstall();
    return result === 'accepted';
  }, [triggerNativeInstall]);

  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  return {
    isInstallable: Boolean(deferredPrompt || (typeof window !== 'undefined' && window.__deferredInstallPrompt)),
    isInstalled,
    isIOS,
    isSafari,
    dismissed,
    install,
    triggerNativeInstall,
    dismiss,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export function usePWAUpdate() {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    return subscribePWAUpdate((worker) => {
      setUpdateReady(Boolean(worker));
    });
  }, []);

  return {
    updateReady,
    refreshApp: applyServiceWorkerUpdate,
  };
}
