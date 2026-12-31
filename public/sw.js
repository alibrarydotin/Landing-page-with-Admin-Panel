/* One More Scoop — Safe, Zero-Bloat Progressive Web App Service Worker */
const SW_VERSION = 'v1.1.1';
const SHELL_CACHE = `oms-shell-${SW_VERSION}`;
const STATIC_CACHE = `oms-static-${SW_VERSION}`;
const MAX_STATIC_ENTRIES = 80;

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

const EXCLUDED_EXTENSIONS = /\.(pdf|epub|mobi|mp3|wav|ogg|m4a|mp4|webm|mov|wasm|zip|tar|gz)(\?|$)/i;

const EXCLUDED_HOST_PATTERNS = [
  /(^|\.)res\.cloudinary\.com$/i,
  /(^|\.)api\.cloudinary\.com$/i,
  /(^|\.)r2\.dev$/i,
  /(^|\.)r2\.cloudflarestorage\.com$/i,
  /(^|\.)storage\.googleapis\.com$/i,
  /(^|\.)ik\.imagekit\.io$/i,
  /(^|\.)firebasestorage\.googleapis\.com$/i,
  /(^|\.)firestore\.googleapis\.com$/i,
  /(^|\.)identitytoolkit\.googleapis\.com$/i,
  /(^|\.)securetoken\.googleapis\.com$/i,
  /(^|\.)firebaseinstallations\.googleapis\.com$/i,
  /(^|\.)firebaseio\.com$/i,
  /(^|\.)youtube\.com$/i,
  /(^|\.)youtube-nocookie\.com$/i,
  /(^|\.)googlevideo\.com$/i,
  /(^|\.)ytimg\.com$/i,
  /(^|\.)maps\.googleapis\.com$/i,
];

const CACHEABLE_EXTERNAL_FONTS = [
  /(^|\.)fonts\.googleapis\.com$/i,
  /(^|\.)fonts\.gstatic\.com$/i,
];

function shouldBypassCompletely(request, url) {
  if (request.method !== 'GET') return true;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;

  // CRITICAL: Never intercept HTTP Range requests (PDF/EPUB Byte-Range streaming & media)
  if (request.headers.has('range')) return true;

  // Never cache Vite dev internals, source modules, or HMR sockets
  if (
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.pathname.startsWith('/@id/') ||
    url.pathname.startsWith('/@fs/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/src/') ||
    /\.(ts|tsx|jsx|map)(\?|$)/i.test(url.pathname)
  ) {
    return true;
  }

  // Never cache backend API routes or large document/media downloads
  if (url.pathname.startsWith('/api/')) return true;
  if (EXCLUDED_EXTENSIONS.test(url.pathname) || EXCLUDED_EXTENSIONS.test(url.search)) return true;

  // Strict exclusion of cloud storage, streaming, Firebase/Firestore & video hosts
  if (EXCLUDED_HOST_PATTERNS.some((re) => re.test(url.hostname))) return true;

  // Only allow same-origin assets + Google Fonts; bypass all other cross-origin requests
  const isSameOrigin = url.origin === self.location.origin;
  const isGoogleFont = CACHEABLE_EXTERNAL_FONTS.some((re) => re.test(url.hostname));
  if (!isSameOrigin && !isGoogleFont) return true;

  return false;
}

function isStaticAsset(request, url) {
  const isGoogleFont = CACHEABLE_EXTERNAL_FONTS.some((re) => re.test(url.hostname));
  if (isGoogleFont) return true;

  const dest = request.destination;
  if (['script', 'style', 'font', 'image'].includes(dest)) return true;
  return /\.(js|mjs|css|woff2?|ttf|otf|png|jpg|jpeg|webp|svg|ico)$/i.test(url.pathname);
}

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxEntries) {
      const toDelete = keys.slice(0, keys.length - maxEntries);
      await Promise.all(toDelete.map((req) => cache.delete(req)));
    }
  } catch {
    // non-fatal cleanup error
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            fetch(url, { cache: 'reload' }).then((res) => {
              if (res && res.ok) return cache.put(url, res);
              return undefined;
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('oms-') && k !== SHELL_CACHE && k !== STATIC_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldBypassCompletely(request, url)) return;

  // Never cache sw.js itself so updates are always discovered promptly
  if (url.origin === self.location.origin && url.pathname === '/sw.js') {
    return;
  }

  const accept = request.headers.get('accept') || '';
  const isNavigation = request.mode === 'navigate' || accept.includes('text/html');

  // 1. Network-First for HTML / App Shell navigations
  if (isNavigation) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.status === 200) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put('/index.html', copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached =
            (await caches.match(request)) ||
            (await caches.match('/index.html')) ||
            (await caches.match('/'));
          if (cached) return cached;
          return new Response(
            '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — One More Scoop</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#24262e;color:#fbf9f5;font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:24px}.card{max-width:360px;padding:28px;border:1px solid rgba(255,255,255,.15);border-radius:16px;background:rgba(255,255,255,.04)}h1{font-size:20px;margin:0 0 8px}p{font-size:14px;color:rgba(251,249,245,.78);line-height:1.5;margin:0 0 20px}button{background:#fbf9f5;color:#1c1917;border:0;border-radius:999px;padding:10px 20px;font-weight:600;cursor:pointer}</style></head><body><div class="card"><h1>You are offline</h1><p>Reconnect to the internet to stream new PDF brochures, EPUB eBooks, and live store updates.</p><button onclick="location.reload()">Try Again</button></div></body></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        })
    );
    return;
  }

  // 2. Stale-While-Revalidate for lightweight static UI assets (JS, CSS, Fonts, Icons)
  if (isStaticAsset(request, url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && (response.status === 200 || response.type === 'opaque')) {
              // Skip unexpectedly large payloads (> 3 MB) so storage never bloats
              const cl = Number(response.headers.get('content-length') || 0);
              if (!cl || cl < 3 * 1024 * 1024) {
                cache
                  .put(request, response.clone())
                  .then(() => trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES))
                  .catch(() => {});
              }
            }
            return response;
          })
          .catch(() => undefined);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const net = await networkPromise;
        return net || new Response('', { status: 504, statusText: 'Offline' });
      })
    );
  }
});
