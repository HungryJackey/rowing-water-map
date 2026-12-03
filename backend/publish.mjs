// The scheduled job. It runs Pravaek V2's server code and the Rowers for Water collector here, the way their
// own sites run them, then saves what the map needs to Cloudflare KV, where the Worker reads it. Cloudflare's
// free plan allows a Worker 10 ms of CPU per request, and building the club snapshot takes ~30 ms, so the heavy
// work happens in this job (GitHub Actions, every 30 minutes) and the Worker only hands out the results.
//
//   node backend/publish.mjs --to local   writes backend/out/, plus kv-bulk.json for `wrangler kv bulk put --local`
//   node backend/publish.mjs --to kv      needs CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN and KV_NAMESPACE_ID
//
// Everything a run needs to remember (the collector's last readings, Pravaek's cached imports, rain holds) is
// kept in one KV value, `state`, so the job itself has no disk or database between runs.
import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { buildBackend } from './build.mjs';
import { NOAA_QPE, noaaSample, weatherCaution } from './pravaek/weather.js';
import { AIRNOW_FILE, parseAirNow } from './pravaek/air-quality.js';
import { LIVE_CSO_URL, liveOverflowData, parseLiveCso, regionalOverflowData } from './pravaek/services.js';
import { clubReports } from './club-reports.mjs';

export const KEYS = ['snapshot', 'colors', 'conditions', 'regattas', 'aqi', 'overflows', 'reports', 'meta'];
// How long a snapshot's colours count as current. Pravaek's live site rebuilds per request and uses 2 minutes;
// this copy is rebuilt about every 30 minutes, and GitHub can start a scheduled run late.
export const EXPIRES_MS = 2 * 3600e3;
export const REFRESH_SECONDS = 600;
const ORGANIZER_EVERY_MS = 12 * 3600e3;
// Pravaek V2 asks this address for the collector's readings. Here the collector runs in the same job instead.
export const COLLECTOR_URL = 'https://rowing-conditions-snapshot.riversroots125.chatgpt.site/api/conditions';
const RAIN_CHUNK = 400;
const RAIN_NOTE = 'NOAA MRMS radar estimate in inches, approximately 1 km resolution. Not a dock rain gauge. Readings older than 3 hours are No data.';

// ---- the database Pravaek's code expects (Cloudflare D1), for the one table its public routes use
export function recordsDB(rows = new Map()) {
  const key = (kind, id) => `${kind}\u0000${id}`;
  const prepare = (sql) => {
    const s = sql.replace(/\s+/g, ' ').trim();
    let args = [];
    const all = async () => {
      if (/^SELECT (data|id) FROM records WHERE kind ?= ?\?$/.test(s)) {
        const col = s.startsWith('SELECT id') ? 'id' : 'data';
        const results = [];
        for (const [k, data] of rows) {
          const [kind, id] = k.split('\u0000');
          if (kind === args[0]) results.push(col === 'id' ? { id } : { data });
        }
        return { results };
      }
      if (/^SELECT data FROM records WHERE kind ?= ?\? AND id ?= ?\?$/.test(s)) {
        const data = rows.get(key(args[0], args[1]));
        return { results: data === undefined ? [] : [{ data }] };
      }
      throw new Error(`Unsupported query in this copy: ${s}`);
    };
    const stmt = {
      bind(...a) { args = a; return stmt; },
      all,
      async first() { return (await all()).results[0] || null; },
      async run() {
        if (/^INSERT INTO records ?\(kind,id,data\) VALUES ?\(\?,\?,\?\)( ON CONFLICT.*)?$/.test(s)) {
          if (!/ON CONFLICT/.test(s) && rows.has(key(args[0], args[1]))) throw new Error('UNIQUE constraint failed: records.kind, records.id');
          rows.set(key(args[0], args[1]), args[2]);
          return { success: true };
        }
        if (/^DELETE FROM records WHERE kind ?= ?\? AND id ?= ?\?$/.test(s)) { rows.delete(key(args[0], args[1])); return { success: true }; }
        throw new Error(`Unsupported statement in this copy: ${s}`);
      },
    };
    return stmt;
  };
  return { prepare, batch: async (list) => { const out = []; for (const x of list) out.push(await x.run()); return out; }, rows };
}

// ---- the storage bucket the collector expects (Cloudflare R2), for the two objects it reads back
const KEEP = new Set(['conditions/latest.json', 'conditions/attempt.json']);
export function bucketShim(objects = {}) {
  let n = 0;
  return {
    objects,
    async get(k) {
      if (!(k in objects)) return null;
      const text = objects[k];
      return { etag: `e${n}`, json: async () => JSON.parse(text), text: async () => text };
    },
    // One job at a time (the workflow's concurrency group), so the collector's write lease always succeeds.
    async put(k, v) {
      n += 1;
      if (KEEP.has(k)) objects[k] = typeof v === 'string' ? v : JSON.stringify(v);
      return { key: k, etag: `e${n}` };
    },
  };
}

// ---- rain for every club, in a few batched NOAA requests (Pravaek fetches one club at a time)
const rainRegion = (lat, lng) => (lat > 50 ? 'alaska' : lat >= 18 && lat <= 23 && lng < -150 ? 'hawaii' : lat >= 17 && lat <= 20 && lng > -69 && lng < -64 ? 'carib' : 'conus');

export function rainRecord(club, s24, s48, old, now) {
  const a = s24 ? noaaSample({ samples: [s24] }, 24, now) : { value: null, time: null };
  const b = s48 ? noaaSample({ samples: [s48] }, 48, now) : { value: null, time: null };
  const rain = {
    rain24: a.value, rain48: b.value, time: a.time, time48: b.time,
    redUntil: a.value >= 1 ? new Date(Date.parse(a.time) + 48 * 3600e3).toISOString() : null,
    source: NOAA_QPE, note: RAIN_NOTE,
  };
  // Pravaek's 48-hour hold: a red rain call stays until its own end time, even if later totals drop.
  const same = old && old.lat === club.lat && old.lng === club.lng;
  if (same && Date.parse(old.rain?.redUntil) > now && (!rain.redUntil || Date.parse(old.rain.redUntil) > Date.parse(rain.redUntil))) rain.redUntil = old.rain.redUntil;
  return {
    schemaVersion: 7, clubId: club.id, lat: club.lat, lng: club.lng, checkedAt: new Date(now).toISOString(),
    rain, forecast: null, caution: weatherCaution(rain, null, now), errors: a.value === null ? ['Rainfall unavailable'] : [],
  };
}

export async function refreshRain(db, clubs, fetcher, now) {
  const groups = new Map();
  for (const c of clubs) {
    if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng)) continue;
    const r = rainRegion(c.lat, c.lng);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(c);
  }
  const got = new Map();
  let failures = 0;
  for (const [region, list] of groups) {
    for (const hours of [24, 48]) {
      for (let i = 0; i < list.length; i += RAIN_CHUNK) {
        const chunk = list.slice(i, i + RAIN_CHUNK);
        const body = new URLSearchParams({
          f: 'json', geometryType: 'esriGeometryMultipoint',
          geometry: JSON.stringify({ points: chunk.map((c) => [c.lng, c.lat]), spatialReference: { wkid: 4326 } }),
          mosaicRule: JSON.stringify({ where: `idp_subset = '${region}_QPE_${hours}H'` }),
          returnFirstValueOnly: 'true', outFields: 'idp_validendtime,idp_subset',
        });
        try {
          const r = await fetcher(`${NOAA_QPE}/getSamples`, { method: 'POST', body, headers: { Accept: 'application/json', 'User-Agent': 'RowersForWater (https://rowersforwater.org)' }, signal: AbortSignal.timeout(30000) });
          if (!r.ok) throw new Error(`NOAA ${r.status}`);
          const d = await r.json();
          if (d.error) throw new Error('NOAA error');
          for (const s of d.samples || []) { const c = chunk[s.locationId]; if (c) got.set(`${hours}:${c.id}`, s); }
        } catch {
          failures += 1;
        }
      }
    }
  }
  let withData = 0;
  for (const list of groups.values()) {
    for (const c of list) {
      const oldRow = await db.prepare('SELECT data FROM records WHERE kind = ? AND id = ?').bind('weatherSnapshots', c.id).first();
      const rec = rainRecord(c, got.get(`24:${c.id}`), got.get(`48:${c.id}`), oldRow ? JSON.parse(oldRow.data) : null, now);
      if (rec.rain.rain24 !== null) withData += 1;
      await db.prepare('INSERT INTO records (kind,id,data) VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('weatherSnapshots', c.id, JSON.stringify(rec)).run();
    }
  }
  return { clubs: clubs.length, withData, failedRequests: failures };
}

// ---- snapshot timing for a job that runs every 30 minutes
export function scheduleSnapshot(snap) {
  const out = { ...snap, refreshAfterSeconds: REFRESH_SECONDS, expiresAt: new Date(Date.parse(snap.generatedAt) + EXPIRES_MS).toISOString() };
  out.policy = `${snap.policy} This copy is rebuilt about every 30 minutes; each snapshot expires ${EXPIRES_MS / 3600e3} hours after it was made.`;
  return out;
}
// Pravaek's /api/v1/colors is the snapshot without the directory and connections.
export function colorsOf(snap) {
  const { clubs, connections, ...rest } = snap;
  return rest;
}

// ---- where results go
export function kvStore({ CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, KV_NAMESPACE_ID: ns }) {
  if (!account || !token || !ns) throw new Error('Set CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN and KV_NAMESPACE_ID');
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${ns}`;
  const auth = { Authorization: `Bearer ${token}` };
  return {
    async get(key) {
      const r = await fetch(`${base}/values/${encodeURIComponent(key)}`, { headers: auth, signal: AbortSignal.timeout(30000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`KV read ${key}: ${r.status}`);
      return r.text();
    },
    async putMany(pairs) {
      const r = await fetch(`${base}/bulk`, { method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(pairs), signal: AbortSignal.timeout(60000) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.success === false) throw new Error(`KV write: ${r.status} ${JSON.stringify(d.errors || [])}`);
    },
  };
}
export function fileStore(dir) {
  // "imports:king-county" would read as a URL scheme, so the colon becomes "__" in file names.
  const file = (key) => new URL(`./${key.replaceAll(':', '__')}.json`, dir);
  return {
    async get(key) { try { return await fs.readFile(file(key), 'utf8'); } catch { return null; } },
    async putMany(pairs) {
      await fs.mkdir(dir, { recursive: true });
      for (const { key, value } of pairs) await fs.writeFile(file(key), value);
      // Same pairs, in the shape `wrangler kv bulk put --local` reads, for `npm run dev`.
      let bulk = [];
      try { bulk = JSON.parse(await fs.readFile(new URL('kv-bulk.json', dir), 'utf8')); } catch { /* first run */ }
      const byKey = new Map(bulk.map((p) => [p.key, p]));
      for (const p of pairs) byKey.set(p.key, p);
      await fs.writeFile(new URL('kv-bulk.json', dir), JSON.stringify([...byKey.values()]));
    },
  };
}

// What the job remembers between runs. Each public import source has its own KV value (one source can hold
// 10,000 samples, ~5 MB) and is written only when it changed; everything else is one `state` value.
// KV on the free plan allows 1,000 writes a day: ~9 per run plus the few sources due for a re-read.
const IMPORT_KIND = 'publicImports';
export async function loadState(store) {
  const saved = JSON.parse((await store.get('state')) || '{}');
  const records = new Map(saved.records || []);
  const importText = {};
  for (const id of saved.importKeys || []) {
    const text = await store.get(`imports:${id}`);
    if (text != null) { records.set(`${IMPORT_KIND}\u0000${id}`, text); importText[id] = text; }
  }
  return { records, importText, saved };
}
export function stateOf(rows, importText, bucketObjects, memo) {
  const main = []; const importKeys = []; const pairs = [];
  for (const [k, v] of rows) {
    const [kind, id] = k.split('\u0000');
    if (kind !== IMPORT_KIND) { main.push([k, v]); continue; }
    importKeys.push(id);
    if (importText[id] !== v) pairs.push({ key: `imports:${id}`, value: v });
  }
  pairs.push({ key: 'state', value: JSON.stringify({ version: 2, records: main, importKeys, bucket: bucketObjects, memo }) });
  return pairs;
}

async function timed(meta, name, fn) {
  const t0 = Date.now();
  try {
    const value = await fn();
    meta.parts[name] = { ok: true, ms: Date.now() - t0 };
    return value;
  } catch (err) {
    meta.parts[name] = { ok: false, ms: Date.now() - t0, error: String(err?.message || err).slice(0, 300) };
    console.error(`${name}: ${meta.parts[name].error}`);
    return undefined;
  }
}

// Runs both backends in this process: first the Rowers for Water collector (water samples, CRWA flags, lab
// results, on its own 15-minute/hourly/daily rhythm), then Pravaek V2's server, whose requests for the
// collector's readings are answered from this run. Returns call(path) for Pravaek's routes.
export async function openBackend({ db = recordsDB(), bucket = bucketShim(), now = Date.now(), meta = { parts: {} } } = {}) {
  await buildBackend();
  const file = (p) => pathToFileURL(new URL(p, import.meta.url).pathname).href;
  const rfw = await import(file('./.build/rfw/worker.js'));
  const realFetch = globalThis.fetch;
  const collected = await timed(meta, 'collector', () => rfw.conditions(bucket, realFetch, now));
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url;
    if (url === COLLECTOR_URL) return collected ? Response.json(collected) : new Response('{"error":"unavailable"}', { status: 503, headers: { 'content-type': 'application/json' } });
    return realFetch(input, init);
  };
  const pv = (await import(`${file('./.build/pravaek-server.mjs')}?t=${now}`)).default;
  const pending = [];
  const ctx = { waitUntil: (p) => pending.push(p), passThroughOnException() {} };
  const settle = () => Promise.allSettled(pending.splice(0));
  return {
    db, bucket, realFetch, settle,
    async call(path) {
      const r = await pv.fetch(new Request(`https://map.local${path}`), { DB: db }, ctx);
      const text = await r.text();
      if (!r.ok) throw new Error(`${path} answered ${r.status}: ${text.slice(0, 200)}`);
      return text;
    },
    async close() { await settle(); globalThis.fetch = realFetch; },
  };
}

export const localOut = new URL('./out/', import.meta.url);

export async function publish({ to = 'local', env = process.env, outDir = localOut, now = Date.now() } = {}) {
  const store = to === 'kv' ? kvStore(env) : fileStore(outDir);
  const { records, importText, saved } = await loadState(store);
  const db = recordsDB(records);
  const bucket = bucketShim(saved.bucket || {});
  const memo = saved.memo || {};
  const meta = { generatedAt: new Date(now).toISOString(), schedule: 'about every 30 minutes', parts: {} };
  const out = {};

  const backend = await openBackend({ db, bucket, now, meta });
  const { call, realFetch } = backend;
  try {
    // 2. Rain for every club, then Pravaek's snapshot (colours, connections, sources) from all of it.
    const clubs = JSON.parse(await fs.readFile(new URL('./pravaek/clubs.json', import.meta.url), 'utf8'));
    meta.rain = await timed(meta, 'rain', () => refreshRain(db, clubs, realFetch, now));
    // Every public import source (city, waterkeeper and coastal programs), each on Pravaek's own refresh interval
    // (5 hours after a good read, 30 minutes after a failed one). Pravaek's site does this when its app opens.
    meta.imports = await timed(meta, 'imports', async () => {
      const { sources } = JSON.parse(await call('/api/public-sources'));
      return { sources: sources.length, ok: sources.filter((s) => s.state === 'ok').length, failing: sources.filter((s) => s.state !== 'ok').map((s) => s.id) };
    });
    const snap = await timed(meta, 'snapshot', async () => scheduleSnapshot(JSON.parse(await call('/api/v1/snapshot'))));
    if (snap) {
      out.snapshot = JSON.stringify(snap);
      out.colors = JSON.stringify(colorsOf(snap));
      meta.colors = snap.colors.reduce((m, c) => { const k = `${c.tone}/${c.trigger || ''}`; m[k] = (m[k] || 0) + 1; return m; }, {});
    }

    // 3. Water evidence and the regatta calendar (organizer pages are checked twice a day).
    out.conditions = await timed(meta, 'conditions', () => call('/api/conditions'));
    if (!memo.organizersAt || now - Date.parse(memo.organizersAt) > ORGANIZER_EVERY_MS) {
      await timed(meta, 'organizers', () => call('/api/regattas-refresh'));
      if (meta.parts.organizers.ok) memo.organizersAt = new Date(now).toISOString();
    }
    out.regattas = await timed(meta, 'regattas', () => call('/api/regattas'));
    await backend.settle();

    // 4. Air quality: AirNow's hourly file, parsed here; the Worker only picks the nearest reporting area.
    const aqi = await timed(meta, 'aqi', async () => {
      const r = await realFetch(AIRNOW_FILE, { headers: { Accept: 'text/plain, */*' }, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`AirNow ${r.status}`);
      return { checkedAt: new Date().toISOString(), source: AIRNOW_FILE, rows: parseAirNow(await r.text()) };
    });
    if (aqi) out.aqi = JSON.stringify(aqi);

    // 5. Overflow reports: King County's live feed, and the Charles River and Portland notices.
    const overflows = await timed(meta, 'overflows', async () => {
      const seattle = await liveOverflowData(47.6062, -122.3321, null);
      const r = await realFetch(LIVE_CSO_URL, { headers: { Accept: '*/*' }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`King County ${r.status}`);
      const { events, ...template } = seattle;
      const result = { checkedAt: new Date().toISOString(), seattle: { ...template, rows: parseLiveCso(await r.text()) } };
      for (const region of ['charles', 'portland']) {
        try { result[region] = await regionalOverflowData(region); } catch (err) { result[region] = { error: String(err?.message || err) }; }
      }
      return result;
    });
    if (overflows) out.overflows = JSON.stringify(overflows);

    // 6. Water tests clubs reported through R4HW's form and R4HW approved (backend/club-reports.mjs). If the sheet
    // can't be read, nothing is written, so the reports already on the map stay up.
    const clubIds = new Set([...clubs.map((c) => c.id), ...(snap?.clubs || []).map((c) => c.id)]);
    const reports = await timed(meta, 'reports', () => clubReports({ csvUrl: env.CLUB_REPORTS_CSV, formLink: env.CLUB_REPORT_FORM, clubIds, fetcher: realFetch, now }));
    if (reports) {
      out.reports = JSON.stringify(reports);
      meta.reports = { form: Boolean(reports.form), sheet: reports.sheet, ...reports.counts, problems: reports.problems };
    }
  } finally {
    await backend.close();
  }

  meta.ok = Boolean(out.snapshot);
  const pairs = Object.entries(out).filter(([, v]) => typeof v === 'string').map(([key, value]) => ({ key, value }));
  pairs.push({ key: 'meta', value: JSON.stringify(meta) });
  pairs.push(...stateOf(db.rows, importText, bucket.objects, memo));
  await store.putMany(pairs);
  return { meta, written: pairs.map((p) => `${p.key} (${Math.round(p.value.length / 1024)} KB)`) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const to = process.argv.includes('--to') ? process.argv[process.argv.indexOf('--to') + 1] : 'local';
  const t0 = Date.now();
  const { meta, written } = await publish({ to });
  for (const [name, p] of Object.entries(meta.parts)) console.log(`${p.ok ? 'ok  ' : 'FAIL'} ${name} ${p.ms} ms${p.error ? ` (${p.error})` : ''}`);
  if (meta.rain) console.log(`rain: ${meta.rain.withData} of ${meta.rain.clubs} clubs have a current radar total`);
  if (meta.imports) console.log(`imports: ${meta.imports.ok} of ${meta.imports.sources} sources read${meta.imports.failing.length ? `; failing: ${meta.imports.failing.join(', ')}` : ''}`);
  if (meta.colors) console.log('colours:', JSON.stringify(meta.colors));
  if (meta.reports) console.log(`club reports: form ${meta.reports.form ? 'set' : 'not set'}, sheet ${meta.reports.sheet ? `read, ${meta.reports.shown} shown of ${meta.reports.rows} rows (${meta.reports.unmatched} unknown club, ${meta.reports.skipped} without a usable date or result, ${meta.reports.old} older than 2 years)` : 'not set'}${meta.reports.problems.length ? `; ${meta.reports.problems.join(' ')}` : ''}`);
  console.log(`wrote to ${to}: ${written.join(', ')} in ${Math.round((Date.now() - t0) / 1000)} s`);
  // A failed snapshot fails the GitHub run, so whoever owns the workflow gets GitHub's failure email.
  if (!meta.ok) process.exitCode = 1;
}
