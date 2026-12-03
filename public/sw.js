// Service worker Impossible Remi — tanpa dependensi.
// - App shell + aset statis: cache-first (diisi saat install + saat runtime).
// - Navigasi: network-first, fallback ke cache bila offline.
// - /api dan semua origin lain (Supabase/auth): tidak disentuh, langsung network.
// - Jalur dev Vite (/src/, /@vite, /@fs): tidak di-cache supaya dev tetap segar.
const CACHE = 'impossible-remi-v1';
const PRECACHE = [
  '/', '/index.html', '/manifest.json',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png',
  '/table.glb'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.allSettled(PRECACHE.map(u => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return; // Supabase/auth/dll: biarkan network
  if (url.pathname.startsWith('/api')) return;     // data game: selalu network
  if (url.pathname.startsWith('/src/') || url.pathname.startsWith('/@vite') ||
      url.pathname.startsWith('/@fs') || url.pathname.startsWith('/node_modules')) return;

  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then(r => {
          if (r && r.ok) {
            const copy = r.clone();
            caches.open(CACHE).then(c => c.put('/index.html', copy));
          }
          return r;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Aset statis (JS/CSS hasil build, /cards, /audio, /icons, table.glb): cache-first.
  e.respondWith(
    caches.match(e.request).then(hit => {
      if (hit) return hit;
      return fetch(e.request).then(r => {
        if (r && r.ok) {
          const copy = r.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return r;
      });
    })
  );
});
