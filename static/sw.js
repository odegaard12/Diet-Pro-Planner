/*
 * Diet Pro Planner · offline shell (served at /sw.js, version injected by the server).
 * Network first for everything: online you always get the latest UI and data; offline the
 * last copy is shown read-only. Writes (POST/PUT/DELETE) are never cached here; the page queues
 * offline meals/weights/workouts in localStorage (see app.js).
 * Recipe/food photos are the only other thing cached (PHOTO_RE); handle() in app.js purges every dpp-* cache on 401.
 */
const CACHE = 'dpp-__DPP_VERSION__';
const SHELL = ['/', '/static/manifest.webmanifest', '/static/icon-192.png', '/static/icon-512.png'];
// Read-only API snapshots worth having offline (last values seen on this device).
// Private photos (recipes/foods): cache-first, refreshed in the background. Nothing else under /api/ is stored besides API_READS.
const PHOTO_RE = /^\/api\/(templates|foods)\/\d+\/photo$/;
const API_READS = ['/api/state', '/api/profile', '/api/food-intel/day', '/api/smart-coach/day', '/api/analytics/overview', '/api/body-snapshot/latest'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => null).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dpp-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const cacheable = req.mode === 'navigate' || url.pathname.startsWith('/static/') || API_READS.includes(url.pathname);
  if (PHOTO_RE.test(url.pathname)) {
    // Keyed by path (no ?v=): show the saved copy at once, refresh it in the background.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(url.pathname);
      const fresh = fetch(new Request(url.pathname, {credentials: 'same-origin'})).then((res) => {
        if (res.ok) cache.put(url.pathname, res.clone());
        else if (res.status === 404) cache.delete(url.pathname);
        return res;
      });
      if (hit) { fresh.catch(() => null); return hit; }
      return fresh.catch(() => new Response('', {status: 503}));
    })());
    return;
  }
  if (!cacheable) return;
  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      // Only keep real app responses (never the login page served for "/" while logged out).
      const isLogin = req.mode === 'navigate' && (res.headers.get('content-security-policy') || '').includes("default-src 'none'");
      if (res.ok && !res.redirected && !isLogin) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? '/' : req, copy));
      }
      return res;
    } catch (err) {
      const hit = await caches.match(req.mode === 'navigate' ? '/' : req);
      if (hit) return hit;
      if (url.pathname.startsWith('/api/')) {
        return new Response(JSON.stringify({error: 'Sin conexión con la Raspberry'}), {status: 503, headers: {'Content-Type': 'application/json'}});
      }
      throw err;
    }
  })());
});
