// The Worker answers an allowlist of read-only routes from what the scheduled job stored, plus live tides and
// layers, and refuses everything else. It never calls Pravaek's site.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { forgetAll, handleApi, routeFor } from '../worker/api.js';
import { airQualityFrom, csoRowState, overflowsFrom } from '../worker/stored.js';
import { liveOverflowData, parseLiveCso } from '../backend/pravaek/services.js';

const u = (p) => new URL(`https://map.example${p}`);
const kv = (values) => ({ DATA: { get: async (k) => (k in values ? values[k] : null) } });
const get = (p, env) => handleApi(new Request(u(p)), env);

test('allowed routes, with only known parameters', () => {
  assert.equal(routeFor(u('/api/v1/snapshot')).key, 'snapshot');
  assert.equal(routeFor(u('/api/v1/colors')).key, 'colors');
  assert.equal(routeFor(u('/api/conditions')).key, 'conditions');
  assert.equal(routeFor(u('/api/regattas')).key, 'regattas');
  assert.equal(routeFor(u('/api/health')).key, 'meta');
  assert.equal(routeFor(u('/api/club-reports')).key, 'reports');
  assert.deepEqual(routeFor(u('/api/air-quality?lat=42.36&lng=-71.08')), { kind: 'aqi', lat: 42.36, lng: -71.08, ttl: 900 });
  assert.equal(routeFor(u('/api/context/tides?lat=37.43&lng=-122.16&station=9414523')).path, '/api/context/tides?lat=37.4300&lng=-122.1600&station=9414523');
  assert.equal(routeFor(u('/api/layers?kind=wastewater&bbox=-71.2,42.3,-71.0,42.4')).path, '/api/layers?kind=wastewater&bbox=-71.2%2C42.3%2C-71.0%2C42.4');
  assert.equal(routeFor(u('/api/context/live-overflows?lat=42.36&lng=-71.08&club=usrowing-92786')).club, 'usrowing-92786');
});

test('anything else is refused', () => {
  const refused = [
    '/api/conditions?format=status',
    '/api/v1/snapshot?club=x',
    '/api/v1/colors?club=../../admin',
    '/api/layers?kind=testing&bbox=1,2,3,4',
    '/api/layers?kind=pollution&bbox=everything',
    '/api/air-quality?lat=999&lng=0',
    '/api/air-quality?lat=1&lng=2&url=https://evil.example',
    '/api/context/tides?lat=1&lng=2&station=abc',
    '/api/platform/auth/session',
    '/api/weather-refresh',
    '/api/regattas-refresh',
    '/api/public-sources',
    '/api/club-reports?club=usrowing-94022',
  ];
  for (const p of refused) assert.ok(routeFor(u(p)).error, p);
});

test('stored routes hand out what the job saved; nothing saved yet is a 503; v1 is never browser-cached', async () => {
  forgetAll();
  const env = kv({ snapshot: '{"schemaVersion":"1","colors":[]}', regattas: '{"events":[]}' });
  const snap = await get('/api/v1/snapshot', env);
  assert.equal(snap.status, 200);
  assert.equal(snap.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await snap.json(), { schemaVersion: '1', colors: [] });
  const reg = await get('/api/regattas', env);
  assert.equal(reg.headers.get('cache-control'), 'public, max-age=300');
  assert.equal((await get('/api/conditions', env)).status, 503);
  assert.equal((await handleApi(new Request(u('/api/regattas'), { method: 'POST' }), env)).status, 405);
  assert.equal((await get('/api/club-reports', env)).status, 503);
  forgetAll();
  const reports = await get('/api/club-reports', kv({ reports: '{"form":null,"clubs":{}}' }));
  assert.equal(reports.status, 200);
  assert.equal(reports.headers.get('cache-control'), 'public, max-age=300');
});

test('air quality: nearest AirNow reporting area from the stored rows, or Pravaek’s “unavailable” answer', async () => {
  forgetAll();
  const now = Date.now();
  const rows = [
    { area: 'Boston', state: 'MA', lat: 42.36, lng: -71.06, value: 41, label: 'Good', tone: 'good', observedAt: new Date(now - 3600e3).toISOString(), pollutant: 'OZONE', agency: 'MA DEP', source: 'x' },
    { area: 'Albany', state: 'NY', lat: 42.65, lng: -73.75, value: 60, label: 'Moderate', tone: 'moderate', observedAt: new Date(now - 3600e3).toISOString(), pollutant: 'PM2.5', agency: 'NY DEC', source: 'x' },
  ];
  const a = airQualityFrom({ checkedAt: 'then', rows }, 42.37, -71.1, now);
  assert.equal(a.area, 'Boston');
  assert.equal(a.status, 'current');
  assert.equal(a.checkedAt, 'then');
  const stale = airQualityFrom({ rows: [{ ...rows[0], observedAt: new Date(now - 5 * 3600e3).toISOString() }] }, 42.37, -71.1, now);
  assert.equal(stale.status, 'stale');
  assert.equal(stale.value, null);
  const far = airQualityFrom({ rows }, 30, -90, now);
  assert.equal(far.status, 'unavailable');
  const r = await get('/api/air-quality?lat=42.37&lng=-71.1', kv({}));
  assert.equal(r.status, 503);
  assert.equal((await r.json()).label, 'Temporarily unavailable');
});

test('King County overflows: the stored rows give the same answer Pravaek’s live code gives', async () => {
  const fmt = (ms) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return `${p.month}/${p.day}/${p.year} ${p.hour}:${p.minute}`;
  };
  const now = Date.now();
  const csv = [
    'CSO_TagName,X_COORD,Y_COORD,Name,DSN,DateTime,Status',
    `A,-122.33,47.65,Near now,1,${fmt(now - 600e3)},CurrentlyOverflowing`,
    `B,-122.34,47.66,Near recent,2,${fmt(now - 1200e3)},OverflowLast48hrs`,
    `C,-122.32,47.64,Near old,3,${fmt(now - 4 * 3600e3)},CurrentlyOverflowing`,
    `D,-122.20,47.75,Far,4,${fmt(now - 600e3)},NoRecentOverflow`,
  ].join('\n');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(csv);
  let theirs;
  try { theirs = await liveOverflowData(47.65, -122.33, null); } finally { globalThis.fetch = realFetch; }
  const { events, ...template } = theirs;
  const stored = { seattle: { ...template, rows: parseLiveCso(csv, now) } };
  const ours = overflowsFrom(stored, 47.65, -122.33, null, now);
  assert.deepEqual(ours.events, events);
  assert.equal(ours.notice, theirs.notice);
  assert.deepEqual(ours.events.map((e) => e.id), ['A', 'B', 'C']);
  // A row saved while fresh reads as "too old" once 90 minutes have passed.
  assert.equal(csoRowState(stored.seattle.rows[0], now + 2 * 3600e3).state, 'Status unknown: update is too old');
  assert.equal(overflowsFrom(stored, 40.7, -74, null, now).coverage, false);
});

test('Charles River notices: the 48-hour caution is worked out when asked, not when saved', () => {
  const now = Date.now();
  const stored = { charles: { coverage: true, region: 'charles', feeds: [{ provider: 'mwra', events: [{ area: 'Charles River', timingValid: true, end: new Date(now - 47 * 3600e3).toISOString(), status: 'old' }] }] } };
  const at = (t) => overflowsFrom(stored, 42.36, -71.1, 'usrowing-92786', t).feeds[0].events[0].status;
  assert.equal(at(now), 'Ended; within 48-hour caution period');
  assert.equal(at(now + 2 * 3600e3), 'Ended; historical report');
});

test('the Worker code never calls Pravaek’s site', () => {
  for (const f of ['api.js', 'stored.js', 'index.js']) {
    assert.doesNotMatch(fs.readFileSync(new URL(`../worker/${f}`, import.meta.url), 'utf8'), /riversroots125|chatgpt\.site/, f);
  }
  assert.ok(!fs.existsSync(new URL('../worker/proxy.js', import.meta.url)), 'the old proxy is gone');
});
