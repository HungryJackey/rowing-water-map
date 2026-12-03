// Offline support. App files and club and regatta data stay available without a connection.
// Same-origin files use network-first so a new version is never hidden behind an old cache.
// Weather and water responses are kept only as a fallback, and the app always shows how old a reading is.
const VERSION = 'r4hw-v1';
const SHELL = `${VERSION}-shell`;
const LIVE = `${VERSION}-live`;
const TILES = `${VERSION}-tiles`;
const MAX_TILES = 600;

const PRECACHE = [
  './', 'manifest.webmanifest', 'css/app.css', 'css/merged.css',
  'js/main.js', 'js/map.js', 'js/detail.js', 'js/data.js', 'js/config.js', 'js/util.js', 'js/conditions.js', 'js/adapter.js', 'js/pravaek.js', 'js/reports.js', 'js/account.js', 'js/accounts-core.js',
  'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'vendor/fonts/archivo-black.woff2', 'vendor/fonts/space-grotesk.woff2',
  'data/pravaek_clubs.json', 'data/club_enrichment.json', 'data/regattas.json', 'data/meta.json', 'data/rain_legend.json', 'data/scorecard.json', 'data/evidence_snapshot.json',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/mark.png', 'icons/hero.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > max) await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
}

// Saved copies carry the time they were fetched, so the app can say how old they are.
async function stamped(response) {
  const headers = new Headers(response.headers);
  headers.set('x-saved-at', new Date().toISOString());
  return new Response(await response.clone().blob(), { status: response.status, statusText: response.statusText, headers });
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, cacheName === LIVE ? await stamped(response) : response.clone());
    return response;
  } catch (err) {
    const hit = await cache.match(request, { ignoreSearch: false });
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') {
    cache.put(request, response.clone());
    trim(cacheName, MAX_TILES);
  }
  return response;
}

const BASEMAP_HOSTS = ['tiles.openfreemap.org'];
// Weather alerts are left out on purpose: an old "no alerts" answer must never stand in for a real check.
const LIVE_HOSTS = ['api.open-meteo.com', 'mapservices.weather.noaa.gov', 'api.waterdata.usgs.gov'];

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === location.origin) {
    // Pravaek V2 colours (/api/v1/) are never served from a saved copy: an old colour must not look current.
    if (url.pathname.startsWith('/api/v1/')) return;
    if (url.pathname.startsWith('/api/')) event.respondWith(networkFirst(request, LIVE));
    else event.respondWith(networkFirst(request, SHELL).catch(async () => (await caches.match('./')) || Response.error()));
    return;
  }
  if (BASEMAP_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(request, TILES));
    return;
  }
  // Only JSON answers are worth keeping: raster map images go stale immediately.
  if (LIVE_HOSTS.includes(url.hostname) && !url.pathname.endsWith('/export')) {
    event.respondWith(networkFirst(request, LIVE));
  }
});
