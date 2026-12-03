// The map's /api/* routes. Nothing here calls Pravaek's site any more.
// - Snapshot, colours, water evidence, regattas, air quality, overflows and club reports are built by the scheduled job
//   (backend/publish.mjs, every 30 minutes) and read from Workers KV (binding DATA). Building them takes more
//   CPU than Cloudflare's free plan gives one request (10 ms); handing them out takes about 1 ms.
// - Tides and map layers are small, so they are fetched live with Pravaek V2's own code (backend/pravaek).
// Every route checks its own parameters and refuses anything else, as the old proxy did.
import { serviceApi } from '../backend/pravaek/services.js';
import { AIRNOW_FILE } from '../backend/pravaek/air-quality.js';
import { airQualityFrom, overflowsFrom } from './stored.js';

const NUM = /^-?\d{1,3}(\.\d{1,6})?$/;
const BBOX = /^-?\d{1,3}(\.\d+)?(,-?\d{1,3}(\.\d+)?){3}$/;
const CLUB_ID = /^[A-Za-z0-9_-]{1,80}$/;
const TIDE_STATION = /^\d{7}$/;
const LAYER_KINDS = new Set(['pollution', 'blooms', 'wastewater']);

const json = (body, status, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...headers },
});

function coord(params, key, limit) {
  const raw = params.get(key);
  if (!raw || !NUM.test(raw)) return null;
  const n = Number(raw);
  return Math.abs(n) <= limit ? Number(n.toFixed(4)) : null;
}

const bad = () => ({ error: json({ error: 'bad_request' }, 400) });

// Returns what to serve for an allowed route, or { error }. `ttl` is how long one Worker instance (and, outside
// /api/v1/, the browser) may reuse an answer.
export function routeFor(url) {
  const p = url.searchParams;
  const only = (...keys) => [...p.keys()].every((k) => keys.includes(k));
  const stored = (key, ttl) => (url.search ? bad() : { kind: 'stored', key, ttl });
  switch (url.pathname) {
    case '/api/v1/snapshot': return stored('snapshot', 60);
    case '/api/v1/colors': return stored('colors', 60);
    case '/api/conditions': return stored('conditions', 60);
    case '/api/regattas': return stored('regattas', 300);
    case '/api/health': return stored('meta', 60);
    case '/api/club-reports': return stored('reports', 300);
    case '/api/air-quality': {
      const lat = coord(p, 'lat', 90); const lng = coord(p, 'lng', 180);
      if (!only('lat', 'lng') || lat === null || lng === null) return bad();
      return { kind: 'aqi', lat, lng, ttl: 900 };
    }
    case '/api/context/live-overflows': {
      const lat = coord(p, 'lat', 90); const lng = coord(p, 'lng', 180); const club = p.get('club');
      if (!only('lat', 'lng', 'club') || lat === null || lng === null || (club !== null && !CLUB_ID.test(club))) return bad();
      return { kind: 'overflows', lat, lng, club, ttl: 300 };
    }
    case '/api/context/tides': {
      const lat = coord(p, 'lat', 90); const lng = coord(p, 'lng', 180); const station = p.get('station');
      if (!only('lat', 'lng', 'station') || lat === null || lng === null || !TIDE_STATION.test(station || '')) return bad();
      return { kind: 'live', path: `/api/context/tides?${new URLSearchParams({ lat: lat.toFixed(4), lng: lng.toFixed(4), station })}`, ttl: 1800 };
    }
    case '/api/layers': {
      const kind = p.get('kind'); const bbox = p.get('bbox');
      if (!only('kind', 'bbox') || !LAYER_KINDS.has(kind) || !BBOX.test(bbox || '')) return bad();
      return { kind: 'live', path: `/api/layers?${new URLSearchParams({ kind, bbox })}`, ttl: 300 };
    }
    default:
      return { error: json({ error: 'not_found' }, 404) };
  }
}

// Per-instance memory, so KV is read about once a minute per instance rather than once per visitor, and
// identical live requests in flight share one fetch.
const memory = new Map();
const MAX_ENTRIES = 200;
async function remember(key, ttl, load) {
  const hit = memory.get(key);
  if (hit && 'value' in hit && Date.now() - hit.at < ttl * 1000) return hit.value;
  if (hit?.pending) return hit.pending;
  const pending = load().then((value) => {
    if (memory.size >= MAX_ENTRIES) memory.delete(memory.keys().next().value);
    memory.set(key, { at: Date.now(), value });
    return value;
  }, (err) => { memory.delete(key); throw err; });
  memory.set(key, { pending });
  return pending;
}
export const forgetAll = () => memory.clear();

const readKV = (env, key, ttl) => remember(`kv:${key}`, ttl, async () => {
  const text = await env.DATA?.get(key);
  if (text == null) throw new Error(`${key} not published yet`);
  return text;
});
const readParsed = (env, key, ttl) => remember(`parsed:${key}`, ttl, async () => JSON.parse(await readKV(env, key, ttl)));

async function live(route) {
  return remember(`live:${route.path}`, route.ttl, async () => {
    const r = await serviceApi(new Request(`https://map.local${route.path}`));
    if (!r) throw new Error('no route');
    return { status: r.status, body: await r.text() };
  });
}

export async function handleApi(request, env = {}) {
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD' });
  const route = routeFor(url);
  if (route.error) return route.error;
  // Browsers must not keep shared colours past their own expiry, so v1 routes are never cached client-side.
  const cacheFor = (ok) => (ok && !url.pathname.startsWith('/api/v1/') ? `public, max-age=${route.ttl}` : 'no-store');
  const send = (status, body) => new Response(request.method === 'HEAD' ? null : body, {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': cacheFor(status >= 200 && status < 300) },
  });
  try {
    if (route.kind === 'stored') return send(200, await readKV(env, route.key, route.ttl));
    if (route.kind === 'aqi') {
      try {
        return send(200, JSON.stringify(airQualityFrom(await readParsed(env, 'aqi', 600), route.lat, route.lng)));
      } catch {
        return json({ status: 'unavailable', value: null, label: 'Temporarily unavailable', source: AIRNOW_FILE }, 503);
      }
    }
    if (route.kind === 'overflows') return send(200, JSON.stringify(overflowsFrom(await readParsed(env, 'overflows', 120), route.lat, route.lng, route.club)));
    const r = await live(route);
    return send(r.status, r.body);
  } catch {
    return json({ error: 'unavailable' }, 503);
  }
}
