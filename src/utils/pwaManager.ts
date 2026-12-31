// Safe Service Worker registration & instant update coordinator

type UpdateListener = (waitingWorker: ServiceWorker | null) => void;

const listeners = new Set<UpdateListener>();
let currentWaitingWorker: ServiceWorker | null = null;
let swRegistration: ServiceWorkerRegistration | null = null;
let initialized = false;
let refreshing = false;

function notifyListeners(): void {
  listeners.forEach((cb) => cb(currentWaitingWorker));
}

export function subscribePWAUpdate(listener: UpdateListener): () => void {
  listeners.add(listener);
  listener(currentWaitingWorker);
  return () => {
    listeners.delete(listener);
  };
}

export function applyServiceWorkerUpdate(): void {
  const waiting = currentWaitingWorker || swRegistration?.waiting || null;
  if (waiting) {
    currentWaitingWorker = null;
    notifyListeners();
    try {
      waiting.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      // Fallback below handles immediate reload
    }
    window.setTimeout(() => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    }, 600);
    return;
  }
  if (!refreshing) {
    refreshing = true;
    window.location.reload();
  }
}

export function registerServiceWorker(): void {
  if (initialized || typeof window === 'undefined') return;
  if (!('serviceWorker' in navigator)) return;
  initialized = true;

  if (import.meta.env.DEV) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
    if (typeof caches !== 'undefined') {
      caches
        .keys()
        .then((keys) =>
          Promise.all(keys.filter((k) => k.startsWith('oms-')).map((k) => caches.delete(k)))
        )
        .catch(() => {});
    }
    return;
  }

  const isLocalhost =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '[::1]';
  const isSecure = window.location.protocol === 'https:' || isLocalhost;
  if (!isSecure) return;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  const doRegister = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        swRegistration = registration;

        // If an updated worker is already waiting (e.g., opened in a background tab)
        if (registration.waiting && navigator.serviceWorker.controller) {
          currentWaitingWorker = registration.waiting;
          notifyListeners();
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              currentWaitingWorker = installing;
              notifyListeners();
            }
          });
        });

        // Silently check for a newly deployed Vercel build whenever the user returns to the app
        const checkUpdate = () => {
          if (document.visibilityState === 'visible') {
            registration.update().catch(() => {});
          }
        };
        document.addEventListener('visibilitychange', checkUpdate);
        window.addEventListener('focus', checkUpdate);
      })
      .catch(() => {
        // Non-fatal in preview iframes or restricted browsers
      });
  };

  if (document.readyState === 'complete') {
    doRegister();
  } else {
    window.addEventListener('load', doRegister, { once: true });
  }
}
