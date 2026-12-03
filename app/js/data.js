// All network access. Each call fails on its own, so one dead feed never takes the map down.
// Outlook's calls (forecast, alerts, gauges, USGS, EPA, watersheds, place search) are unchanged.
// The Pravaek V2 calls (shared snapshot, regattas, conditions, layers, AQI, tides, overflows) go to /api/...,
// which worker/index.js forwards. adapter.js turns their answers into the shapes the screens expect.
import { FEEDS } from './config.js';
import { rainWindow, rainByDay, HOUR, normalizeFlood, haversineKm, DAY } from './util.js';
import { adaptClubs, adaptRegattas, adaptSnapshot, adaptStatus, advisoryFlag, attributeStatus, clubStatus, snapshotState } from './adapter.js';

async function getJSON(url, { timeout = 20000, ...opts } = {}) {
  const r = await fetch(url, { signal: AbortSignal.timeout(timeout), ...opts });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

const q = (params) => new URLSearchParams(params).toString();

// A club page asks for the same point's forecast, alerts and gauges more than once. Keep each answer briefly.
const memoStore = new Map();
function memo(key, ttl, fn) {
  const hit = memoStore.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.promise;
  const promise = fn();
  memoStore.set(key, { at: Date.now(), promise });
  promise.catch(() => memoStore.delete(key));
  return promise;
}
const pointKey = (lat, lng) => `${lat.toFixed(3)},${lng.toFixed(3)}`;

// The conditions block (facts, no rowing call) is part of this build (meta.features).
export const conditionsOn = () => (store.meta.features || []).includes('conditions');

// ---- data shipped with the app
// clubs: Pravaek V2's bundled directory (its src/clubs.json), adapted. The live snapshot never replaces it: on
// 27 Nov 2026 Pravaek's live club records held only test edits, such as a test claim that made Princeton National
// Rowing Association an "Admin-verified launch" on water named "dre". status/connections exist only from a live
// snapshot: a saved colour is never shown.
export const store = {
  clubs: [], venues: [], regattas: [], meta: {}, legend: [], scorecard: null, evidence: null, evidenceLive: false,
  enrich: {}, status: new Map(), connections: new Map(), sources: [], shared: null, regattasLive: false,
};

function indexClubs() {
  store.clubById = new Map(store.clubs.map((c) => [c.id, c]));
}

function indexRegattas() {
  store.venueById = new Map(store.venues.map((v) => [v.id, v]));
  store.regattaById = new Map(store.regattas.map((e) => [e.id, e]));
  store.eventsByVenue = new Map();
  for (const e of store.regattas) {
    if (!store.eventsByVenue.has(e.venue_id)) store.eventsByVenue.set(e.venue_id, []);
    store.eventsByVenue.get(e.venue_id).push(e);
  }
}

export async function loadStatic() {
  const [clubs, enrich, regattas, meta, legend, scorecard] = await Promise.all(
    ['pravaek_clubs', 'club_enrichment', 'regattas', 'meta', 'rain_legend', 'scorecard'].map((n) => getJSON(`data/${n}.json`)),
  );
  const r = adaptRegattas(regattas);
  Object.assign(store, { clubs: adaptClubs(clubs, enrich), enrich, venues: r.venues, regattas: r.events, meta, legend, scorecard });
  indexClubs();
  indexRegattas();
}

// ---- Pravaek V2 shared snapshot: colours and source connections (its club list is not used, see store above)
// Pravaek's rules: fetch on launch and resume, poll every refreshAfterSeconds while visible, stop in the
// background, and never present a colour as current after expiresAt.
export async function loadShared() {
  try {
    const snap = adaptSnapshot(await getJSON('/api/v1/snapshot', { timeout: 60000, credentials: 'omit' }), store.enrich);
    store.status = snap.status;
    if (snap.connections) store.connections = snap.connections;
    if (snap.sources) store.sources = snap.sources;
    store.shared = { ...snap.meta, loadedAt: Date.now() };
    return true;
  } catch {
    store.shared = store.shared?.expiresAt ? { ...store.shared, failedAt: Date.now() } : { failed: true, failedAt: Date.now() };
    return false;
  }
}

// Lighter refresh between snapshots: colours only.
export async function refreshColors() {
  try {
    const d = await getJSON('/api/v1/colors', { timeout: 45000, credentials: 'omit' });
    if (d?.schemaVersion !== '1' || !Array.isArray(d.colors)) throw new Error('shape');
    store.status = adaptStatus(d.colors);
    store.shared = { ...(store.shared || {}), generatedAt: d.generatedAt, expiresAt: d.expiresAt, refreshAfterSeconds: Math.max(30, Number(d.refreshAfterSeconds) || 60), failed: false, loadedAt: Date.now() };
    return true;
  } catch {
    store.shared = { ...(store.shared || { failed: true }), failedAt: Date.now() };
    return false;
  }
}

export const sharedState = (now = Date.now()) => snapshotState(store.shared, now);
// Every status says who set it. Only a flag an agency posted keeps its colour; see attributeStatus.
export const statusOf = (id, now = Date.now()) => attributeStatus(clubStatus(store.status, store.shared, id, now), store.connections.get(id));
export const flagFor = (id) => advisoryFlag(statusOf(id));
export const connectionsOf = (id) => store.connections.get(id) || [];

// ---- regattas: Pravaek's live calendar when it answers, the saved copy otherwise
export async function loadRegattasLive() {
  try {
    const r = adaptRegattas(await getJSON('/api/regattas', { timeout: 20000 }));
    if (!r.events.length || !r.venues.length) throw new Error('empty');
    Object.assign(store, { venues: r.venues, regattas: r.events, regattasLive: true, organizerSources: r.organizerSources });
    indexRegattas();
    return true;
  } catch {
    return false;
  }
}

// ---- water evidence: Pravaek's live /api/conditions when reachable, the saved copy otherwise.
// Freshness is always worked out from observation times, so an old snapshot can only ever read as old.
export async function loadEvidence() {
  const snapshot = getJSON('data/evidence_snapshot.json');
  try {
    const live = await getJSON('/api/conditions', { timeout: 20000 });
    if (!Array.isArray(live.stations)) throw new Error('unexpected shape');
    const snap = await snapshot;
    store.evidence = { ...live, labs: snap.labs };
    store.evidenceLive = true;
  } catch {
    store.evidence = await snapshot;
    store.evidenceLive = false;
  }
  return store.evidence;
}

export function stationById(id) {
  return store.evidence?.stations.find((s) => s.station_id === id);
}

export function measurementsFor(id) {
  return (store.evidence?.measurements || []).filter((m) => m.station_id === id);
}

export function nearestEvidence(lat, lng, maxKm = 40, limit = 6) {
  if (!store.evidence) return [];
  const rows = [];
  for (const s of store.evidence.stations) rows.push({ type: 'station', item: s, km: haversineKm(lat, lng, s.latitude, s.longitude) });
  for (const l of store.evidence.labs || []) rows.push({ type: 'lab', item: l, km: haversineKm(lat, lng, l.lat, l.lng) });
  return rows.filter((r) => r.km <= maxKm).sort((a, b) => a.km - b.km).slice(0, limit);
}

// ---- Pravaek V2 point context, through the Worker
export function airQualityAt(lat, lng) {
  return memo(`aq:${pointKey(lat, lng)}`, 3600e3, () => getJSON(`/api/air-quality?${q({ lat: lat.toFixed(4), lng: lng.toFixed(4) })}`, { timeout: 20000 }));
}

export function tidesFor(club) {
  const t = club.tide;
  return memo(`td:${t.station}`, 30 * 60e3, () => getJSON(`/api/context/tides?${q({ lat: club.lat.toFixed(4), lng: club.lng.toFixed(4), station: t.station })}`, { timeout: 20000 }));
}

// Water tests clubs reported through R4HW's form, after R4HW approved them (backend/club-reports.mjs).
export function clubReports() {
  return memo('club-reports', 10 * 60e3, () => getJSON('/api/club-reports', { timeout: 20000 }));
}

export function overflowsAt(lat, lng, clubId) {
  const params = { lat: lat.toFixed(4), lng: lng.toFixed(4), ...(clubId ? { club: clubId } : {}) };
  return memo(`ov:${pointKey(lat, lng)}:${clubId || ''}`, 5 * 60e3, () => getJSON(`/api/context/live-overflows?${q(params)}`, { timeout: 30000 }));
}

// ---- weather at a point
export function forecastAt(lat, lng) {
  return memo(`fc:${pointKey(lat, lng)}`, 10 * 60e3, () => fetchForecast(lat, lng));
}

async function fetchForecast(lat, lng) {
  const url = `${FEEDS.forecast}?${q({
    latitude: lat.toFixed(4),
    longitude: lng.toFixed(4),
    hourly: 'precipitation,precipitation_probability,temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m',
    daily: 'sunrise,sunset',
    timezone: 'auto',
    current: 'temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation',
    past_days: 3,
    forecast_days: 7,
    precipitation_unit: 'inch',
    wind_speed_unit: 'mph',
    temperature_unit: 'fahrenheit',
    timeformat: 'unixtime',
  })}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = await r.json();
  const savedAt = r.headers.get('x-saved-at');
  const hours = { time: d.hourly.time.map((t) => new Date(t * 1000).toISOString()), precipitation: d.hourly.precipitation, probability: d.hourly.precipitation_probability };
  // Group by the place's own calendar day, not the viewer's.
  const offset = (d.utc_offset_seconds || 0) * 1000;
  const shifted = { time: hours.time.map((t) => new Date(Date.parse(t) + offset).toISOString()), precipitation: hours.precipitation };
  const now = Date.now();
  return {
    current: d.current,
    units: d.current_units,
    past72: rainWindow(hours, now - 72 * HOUR, now),
    next48: rainWindow(hours, now, now + 48 * HOUR),
    days: rainByDay(shifted, now + offset),
    utcOffset: offset,
    offset,
    hourly: d.hourly.time.map((t, i) => ({
      t: t * 1000, wind: d.hourly.wind_speed_10m[i], gust: d.hourly.wind_gusts_10m[i], dir: d.hourly.wind_direction_10m?.[i], code: d.hourly.weather_code[i],
      precip: d.hourly.precipitation[i], temp: d.hourly.temperature_2m[i],
    })),
    daily: d.daily.time.map((t, i) => ({
      date: new Date(t * 1000 + offset).toISOString().slice(0, 10),
      sunrise: d.daily.sunrise[i] ? d.daily.sunrise[i] * 1000 : NaN,
      sunset: d.daily.sunset[i] ? d.daily.sunset[i] * 1000 : NaN,
    })),
    checkedAt: savedAt ? Date.parse(savedAt) : now,
    saved: Boolean(savedAt),
  };
}

export function alertsAt(lat, lng) {
  return memo(`al:${pointKey(lat, lng)}`, 5 * 60e3, () => fetchAlerts(lat, lng));
}

async function fetchAlerts(lat, lng) {
  const d = await getJSON(`${FEEDS.nwsAlerts}?point=${lat.toFixed(4)},${lng.toFixed(4)}`, { timeout: 15000, headers: { Accept: 'application/geo+json' } });
  return (d.features || []).map((f) => f.properties);
}

// ---- watersheds
export async function watershedAt(lat, lng, withGeometry = false) {
  const url = `${FEEDS.watershedQuery}?${q({
    geometry: `${lng},${lat}`, geometryType: 'esriGeometryPoint', inSR: 4326, spatialRel: 'esriSpatialRelIntersects',
    outFields: 'huc8,name,states', returnGeometry: withGeometry, outSR: 4326, maxAllowableOffset: 0.002, f: 'geojson',
  })}`;
  const d = await getJSON(url, { timeout: 20000 });
  return d.features?.[0] || null;
}

// ---- flood gauges
export async function gaugesInBox(west, south, east, north, floodOnly) {
  const params = {
    where: floodOnly ? "status IN ('action','minor','moderate','major')" : '1=1',
    outFields: 'gaugelid,location,waterbody,state,status,observed,units,flood,action,obstime,url',
    returnGeometry: true, outSR: 4326, f: 'geojson', resultRecordCount: 1500,
  };
  if (!floodOnly) Object.assign(params, { geometry: `${west},${south},${east},${north}`, geometryType: 'esriGeometryEnvelope', inSR: 4326, spatialRel: 'esriSpatialRelIntersects' });
  const d = await getJSON(`${FEEDS.gauges}?${q(params)}`, { timeout: 25000 });
  for (const f of d.features || []) f.properties.flood_status = normalizeFlood(f.properties.status);
  return d;
}

export function nearestGauge(lat, lng, maxKm = 30) {
  return memo(`ga:${pointKey(lat, lng)}:${maxKm}`, 10 * 60e3, () => fetchNearestGauge(lat, lng, maxKm));
}

async function fetchNearestGauge(lat, lng, maxKm) {
  const dLat = maxKm / 111;
  const dLng = maxKm / (111 * Math.cos((lat * Math.PI) / 180));
  const d = await gaugesInBox(lng - dLng, lat - dLat, lng + dLng, lat + dLat, false);
  const rows = (d.features || []).map((f) => ({ ...f.properties, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], km: haversineKm(lat, lng, f.geometry.coordinates[1], f.geometry.coordinates[0]) }));
  return rows.filter((r) => r.km <= maxKm).sort((a, b) => a.km - b.km).slice(0, 3);
}

// ---- USGS sensors near a point. Readings are context only and never set a status.
export function usgsNear(lat, lng, maxKm = 20) {
  return memo(`us:${pointKey(lat, lng)}:${maxKm}`, 10 * 60e3, () => fetchUsgsNear(lat, lng, maxKm));
}

async function fetchUsgsNear(lat, lng, maxKm) {
  const dLat = maxKm / 111;
  const dLng = maxKm / (111 * Math.cos((lat * Math.PI) / 180));
  const bbox = [lng - dLng, lat - dLat, lng + dLng, lat + dLat].map((n) => n.toFixed(4)).join(',');
  const d = await getJSON(`${FEEDS.usgsLatest}?${q({ f: 'json', bbox, parameter_code: '00060,00010', limit: 60 })}`, { timeout: 15000 });
  const bySite = new Map();
  for (const f of d.features || []) {
    const p = f.properties;
    const id = p.monitoring_location_id;
    // USGS keeps the last value of retired series, some years old. Those are not current readings.
    if (Date.now() - Date.parse(p.time) > 3 * DAY) continue;
    if (!bySite.has(id)) {
      bySite.set(id, { id, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], km: haversineKm(lat, lng, f.geometry.coordinates[1], f.geometry.coordinates[0]), readings: [] });
    }
    bySite.get(id).readings.push({ code: p.parameter_code, value: p.value, unit: p.unit_of_measure, time: p.time, approval: p.approval_status });
  }
  const sites = [...bySite.values()].filter((s) => s.km <= maxKm).sort((a, b) => a.km - b.km).slice(0, 3);
  await Promise.allSettled(sites.map(async (s) => {
    const m = await getJSON(`${FEEDS.usgsSites}/${s.id}?f=json`, { timeout: 10000 });
    s.name = m.properties?.monitoring_location_name;
  }));
  return sites;
}

// ---- impaired-water listing near a point
export async function impairedNear(lat, lng) {
  const out = [];
  const results = await Promise.allSettled([1, 2].map((id) => getJSON(`${FEEDS.impairedQuery(id)}?${q({
    where: "isimpaired='Y'", geometry: `${lng},${lat}`, geometryType: 'esriGeometryPoint', inSR: 4326, distance: 1500, units: 'esriSRUnit_Meter',
    spatialRel: 'esriSpatialRelIntersects', outFields: 'assessmentunitname,recreation_use,overallstatus,waterbodyreportlink,reportingcycle,pathogens,state,organizationname', returnGeometry: false, f: 'json', resultRecordCount: 6,
  })}`, { timeout: 20000 })));
  for (const r of results) if (r.status === 'fulfilled') out.push(...(r.value.features || []).map((f) => f.attributes));
  const seen = new Set();
  return out.filter((a) => (seen.has(a.waterbodyreportlink) ? false : seen.add(a.waterbodyreportlink))).slice(0, 5);
}

// ---- Pravaek V2 local layers, by viewport (pollution = outfalls, blooms, wastewater = plants)
export async function localLayer(kind, bbox) {
  return getJSON(`/api/layers?${q({ kind, bbox: bbox.map((n) => n.toFixed(5)).join(',') })}`, { timeout: 20000 });
}

// ---- place search
export async function searchPlaces(name) {
  const d = await getJSON(`${FEEDS.geocode}?${q({ name, count: 8, language: 'en', format: 'json' })}`, { timeout: 10000 });
  return (d.results || []).filter((p) => p.country_code === 'US');
}

export { DAY };
