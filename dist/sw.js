const CACHE_NAME = 'wordmark-shell-v96';
const AUDIO_CACHE_NAME = 'wordmark-pronunciation-v1';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css?v=73',
  './app.js?v=87',
  './vendor/html2pdf.bundle.min.js?v=1',
  './vendor/dictionary-zh.js?v=4',
  './vendor/syllables.js',
  './vendor/textbooks.js?v=1',
  './vendor/chinese.js?v=1',
  './vendor/poems.js?v=1',
  './vendor/cn-relations.js?v=1',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith('wordmark-shell-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put('./index.html', copy));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then(cached => cached || fetch(request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      }))
    );
    return;
  }

  if (url.hostname === 'dict.youdao.com' && url.pathname === '/dictvoice') {
    const cacheKey = new Request(url.href, { method: 'GET', mode: 'no-cors', credentials: 'omit' });
    event.respondWith(
      caches.open(AUDIO_CACHE_NAME).then(async cache => {
        const cached = await cache.match(url.href);
        if (cached) return cached;
        try {
          const response = await fetch(cacheKey);
          if (response.ok || response.type === 'opaque') {
            await cache.put(cacheKey, response.clone());
          }
          return response;
        } catch (error) {
          return Response.error();
        }
      })
    );
    return;
  }

  if (url.hostname.endsWith('jsdelivr.net') || url.hostname.endsWith('unpkg.com') || url.hostname.endsWith('tessdata.projectnaptha.com')) {
    event.respondWith(
      caches.match(request).then(cached => {
        const network = fetch(request).then(response => {
          if (response.ok || response.type === 'opaque') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        });
        return cached || network;
      })
    );
  }
});
