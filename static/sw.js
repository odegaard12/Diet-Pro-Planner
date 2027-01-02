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
const API_READS = ['/api/state', '/api/profile', '/api/pantry/v2', '/api/food-intel/day', '/api/smart-coach/day', '/api/analytics/overview', '/api/body-snapshot/latest'];

// With poor coverage do not wait forever: open the saved copy. The answer still refreshes the cache when it arrives.
// Once one request proves slow, the rest hardly wait for a while; otherwise page + scripts + data would each take their turn.
const SLOW_MS = 4000, QUICK_MS = 300, SLOW_FOR_MS = 20000;
let slowUntil = 0;
const inTime = (p) => Promise.race([p.then((r) => { slowUntil = 0; return r; }),
  new Promise((_, no) => setTimeout(() => no(new Error('slow')), Date.now() < slowUntil ? QUICK_MS : SLOW_MS))]);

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
  const page = req.mode === 'navigate' && url.pathname === '/'; // not a download: a backup must never stay here as if it were the app
  const cacheable = page || url.pathname.startsWith('/static/') || API_READS.includes(url.pathname);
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
  const isApi = url.pathname.startsWith('/api/');
  const net = (async () => {
      const res = await fetch(req);
      // Only keep real app responses (never the login page served for "/" while logged out).
      const isLogin = page && (res.headers.get('content-security-policy') || '').includes("default-src 'none'");
      if (res.ok && !res.redirected && !isLogin) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(page ? '/' : req, copy));
      }
      return res;
  })();
  event.waitUntil(net.catch(() => null));
  event.respondWith((async () => {
    try {
      return await inTime(net);
    } catch (err) {
      if (err.message === 'slow' && Date.now() >= slowUntil) slowUntil = Date.now() + SLOW_FOR_MS;
      const hit = await caches.match(page ? '/' : req);
      if (hit) return isApi ? new Response(hit.body, {status: 200, headers: {'Content-Type': 'application/json', 'X-DPP-Saved': '1'}}) : hit; // the page says it is a saved copy
      if (err.message === 'slow') return net; // nothing saved: keep waiting
      if (isApi) {
        return new Response(JSON.stringify({error: 'Sin conexión con la Raspberry'}), {status: 503, headers: {'Content-Type': 'application/json'}});
      }
      throw err;
    }
  })());
});
