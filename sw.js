/* Abhyas ERP - offline support: always try the network first, fall back to the last copy */
const CACHE = 'abhyas-erp-1';
const FILES = ['./', 'index.html', 'css/app.css', 'icon.svg', 'manifest.webmanifest', 'fonts/anek-latin.woff2', 'fonts/anek-devanagari-mark.woff2',
  ...['vendor-preact-htm', 'core', 'logic-mm', 'logic-sd', 'logic-pp', 'logic-more', 'seed', 'dict', 'abap', 'ui', 'tx-mm', 'tx-sd', 'tx-fi', 'tx-pp', 'tx-more', 'learn', 'library', 'app'].map((f) => `js/${f}.js`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache: ask the server whether a file changed instead of reusing the browser's copy for ten minutes
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((k) => k.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
