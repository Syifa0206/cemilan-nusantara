const CACHE_NAME = 'el-syifa-pwa-v7';
const STATIC_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './qr.js',
  './manifest.json',
  './assets/favicon.png',
  './assets/hero-coffee.png',
  './images/menu-kopi-susu.png',
  './images/menu-matcha.png',
  './images/menu-croissant.png',
  './images/menu-americano.png',
  './images/menu-v60.png',
  './images/menu-choco.png',
  './images/menu-redvelvet.png',
  './images/menu-lychee-tea.png',
  './images/menu-cinnamon.png',
  './images/menu-brownies.png',
  './images/menu-sandwich.png',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        STATIC_ASSETS.map((url) => cache.add(url))
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) return caches.delete(key);
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Permintaan ke Google Apps Script atau API eksternal tidak di-cache oleh Service Worker
  if (
    url.origin.includes('script.google.com') ||
    url.origin.includes('script.googleusercontent.com') ||
    url.origin.includes('generativelanguage.googleapis.com')
  ) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Untuk navigasi HTML, gunakan network-first dengan fallback cache
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Aset statis: Cache-First dengan fallback network
  event.respondWith(
    caches.match(event.request).then((cached) => {
      return cached || fetch(event.request).then((res) => {
        if (res.ok && event.request.method === 'GET' && url.origin === self.location.origin) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      });
    })
  );
});
