// Answers built from what the scheduled job stored (backend/publish.mjs). These are the parts of Pravaek V2's
// per-location routes that depend on the time a visitor asks, redone here so the stored copy can be up to half
// an hour old without showing a stale state. Each function names the Pravaek function it follows.
import { nearbyAirQuality } from '../backend/pravaek/air-quality.js';
import { overflowRegion, regionalEventStatus } from '../backend/pravaek/services.js';

// Pravaek airQualityApi: nearest AirNow reporting area within 50 km, current only if under 3 hours old.
export function airQualityFrom(stored, lat, lng, now = Date.now()) {
  return { ...nearbyAirQuality(stored.rows, lat, lng, now), checkedAt: stored.checkedAt, refreshAfterSeconds: 3600 };
}

// Pravaek parseLiveCso, the per-row part: whether King County's report is fresh enough to state.
const CSO_STATES = { CurrentlyOverflowing: 'Reported overflowing now', OverflowLast48hrs: 'Reported overflow in the last 48 hours', NoRecentOverflow: 'No recent overflow reported', NoData: 'Status unavailable' };
export function csoRowState(r, now = Date.now()) {
  const age = r.observedAt ? now - Date.parse(r.observedAt) : Infinity;
  const fresh = age >= -300000 && age <= 5400000;
  return {
    ...r,
    state: fresh ? (CSO_STATES[r.rawStatus] || 'Status unavailable') : 'Status unknown: update is too old',
    active: fresh && r.rawStatus === 'CurrentlyOverflowing',
    recent: fresh && r.rawStatus === 'OverflowLast48hrs',
    unknown: !fresh || !CSO_STATES[r.rawStatus] || r.rawStatus === 'NoData',
  };
}

// Pravaek liveOverflowData: Charles River and Portland notices for their named clubs, King County's feed within
// 3 miles around Seattle, and a plain "no feed here" everywhere else.
export function overflowsFrom(stored, lat, lng, clubId, now = Date.now()) {
  const region = overflowRegion(clubId, lat, lng);
  if (region) {
    const r = stored[region];
    if (!r || r.error) throw new Error(`${region} overflow notices unavailable`);
    if (region !== 'charles') return r;
    return { ...r, feeds: r.feeds.map((f) => ({ ...f, events: (f.events || []).map((e) => ({ ...e, status: regionalEventStatus(e, now) })) })) };
  }
  if (lat < 47.4 || lat > 47.8 || lng < -122.6 || lng > -122.1) return { coverage: false, events: [], notice: 'No automatic live overflow feed connected for this area.' };
  const { rows, ...template } = stored.seattle || {};
  if (!rows) throw new Error('King County overflow feed unavailable');
  const distance = (r) => { const rad = Math.PI / 180; const a = Math.sin((r.lat - lat) * rad / 2) ** 2 + Math.cos(lat * rad) * Math.cos(r.lat * rad) * Math.sin((r.lng - lng) * rad / 2) ** 2; return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); };
  const score = (r) => Number(r.active) * 3 + Number(r.recent) * 2 + Number(r.unknown);
  const events = rows.map((r) => ({ ...csoRowState(r, now), distanceMiles: distance(r) }))
    .filter((r) => r.distanceMiles <= 3)
    .sort((a, b) => score(b) - score(a) || a.distanceMiles - b.distanceMiles);
  return { ...template, events };
}
