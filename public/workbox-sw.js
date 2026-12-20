// Workbox Service Worker for Gemini Nexus PWA
// Handles offline caching, runtime caching, and fallback pages

const CACHE_NAME = 'gemini-nexus-v1';
const OFFLINE_URL = '/offline';

// Install event - cache essential assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll([
        '/',
        '/index.html',
        '/_next/static/chunks/app/page',
        '/_next/static/chunks/0gq6_next_dist_compiled',
        '/_next/static/chunks/0its_react-dom',
        '/_next/static/chunks/0its_react-dom_cjs_react-dom-client',
        '/_next/static/chunks/0its_react-dom_1',
        '/_next/static/chunks/turbo',
        '/_next/static/development/_buildManifest.js',
        '/_next/static/development/_ssgManifest.js',
        '/_next/static/development/_clientMiddlewareManifest.js',
        '/manifest.webmanifest',
        '/favicon.ico',
        '/brand/favicon.ico',
        '/brand/apple-icon.png',
        '/brand/icon.png',
        '/css/globals.css',
      ]).catch((e) => {
        // Some assets may not exist at install time; that's ok
        console.log('Workbox install: some assets skipped', e);
      });
    })
  );
  self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  // Claim all clients immediately
  self.clients.claim();
});

// Fetch event - network-first for API, cache-first for assets
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Only handle same-origin requests
  if (url.origin !== self.origin) return;

  // Don't cache API routes
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_next/')) {
    // Network-first for API routes
    event.respondWith(
      fetch(event.request).catch(() => {
        return new Response(JSON.stringify({ error: 'Network error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      })
    );
    return;
  }

  // Cache-first for app shell and assets
  if (
    url.pathname === '/' ||
    url.pathname === '/track' ||
    url.pathname === '/workflow' ||
    url.pathname === '/design' ||
    url.pathname === '/about' ||
    url.pathname === '/faq' ||
    url.pathname === '/privacy' ||
    url.pathname === '/terms'
  ) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(event.request).then((fetchResponse) => {
          // Don't cache non-GET requests
          if (event.request.method !== 'GET') {
            return fetchResponse;
          }
          const responseClone = fetchResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            try {
              cache.put(event.request, responseClone);
            } catch (e) {
              // Ignore put errors
            }
          });
          return fetchResponse;
        });
      }).catch(() => {
        // Fallback to offline page when network fails
        return caches.match(OFFLINE_URL);
      })
    );
    return;
  }

  // Stale-while-revalidate for images and fonts
  if (url.pathname.match(/\.(png|jpg|jpeg|svg|webp|ttf|woff|woff2|eot)$/) || url.pathname.startsWith('/brand/')) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(event.request).then((fetchResponse) => {
          const responseClone = fetchResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone).catch(() => {});
          });
          return fetchResponse;
        });
      }).catch(() => caches.match('/offline'))
    );
    return;
  }

  // Fallback to offline for everything else
  event.respondWith(
    fetch(event.request).catch(() => caches.match(OFFLINE_URL))
  );
});
