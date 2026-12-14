// Data adapter: Pravaek V2 records in, the shapes the Outlook interface draws out.
//
// Pravaek V2 is the source of truth for clubs, water status, source connections and regattas. The Outlook
// screens (map.js, detail.js, main.js) were written for the Outlook data files, so this module translates
// once, in one place, instead of teaching every screen a second format.
//
// Pure functions only: no DOM, no network. The same file runs in the browser and in Node (tests, build).

// ---- water status
// Pravaek tones -> Outlook tone names. The colours and icons then come from Outlook's TONES table, so a
// Pravaek "amber" is drawn exactly like Outlook's "caution". Grey stays grey: unknown is never upgraded.
export const PRAVAEK_TONE = { green: 'ok', amber: 'caution', red: 'avoid', unknown: 'unknown' };

// ---- clubs
// The club type is a guess from the name, offered as a filter and always labelled as a guess.
// Ported from the Outlook build (scripts/build_data.py, club_kind) so both maps sort clubs the same way.
export function clubKind(name = '') {
  const n = name.toLowerCase();
  if (/\b(university|univ\.?|college|collegiate|institute of technology|naval academy|military academy|cal poly|mit|usc|ucla|ucsd)\b/.test(n)) return 'college';
  if (/\b(high school|hs|prep|preparatory|academy|school|scholastic|jesuit|catholic)\b/.test(n)) return 'school';
  if (/\b(junior|juniors|youth)\b/.test(n)) return 'junior';
  if (/\bmasters?\b/.test(n)) return 'masters';
  return 'club';
}

// Pravaek describes each pin in words ("Directory location · launch unverified", "Named boathouse · CRWA
// station map", ...). Outlook draws two pin styles: a directory pin, or a located boathouse.
export function locationQuality(locationType) {
  return !locationType || /^directory/i.test(locationType) ? 'directory' : 'boathouse';
}

// The live API has carried QA fixtures such as "Trial Checklist Club (TEST ONLY)". They are not clubs.
const TEST_RECORD = /\btest only\b|\btest location\b/i;

export function isPublicClub(c) {
  return Boolean(c && c.id && c.name && Number.isFinite(c.lat) && Number.isFinite(c.lng)
    && !TEST_RECORD.test(c.name) && !TEST_RECORD.test(c.waterBody || ''));
}

// Two clubs on the same pin open a short list instead of one club. Rounded so float noise cannot split a pin.
export const pinKey = (c) => `${Number(c.lat).toFixed(5)},${Number(c.lng).toFixed(5)}`;

// One Pravaek club -> one Outlook club. `enrich` holds what Pravaek does not record (state, HUC8 watershed,
// type guess), keyed by club id, from the Outlook data build. Missing enrichment stays missing.
export function adaptClub(p, enrich = {}) {
  const e = enrich[p.id] || {};
  return {
    id: p.id,
    name: p.name,
    short: p.short || p.name,
    lat: p.lat,
    lng: p.lng,
    kind: e.kind || clubKind(p.name),
    location_quality: locationQuality(p.locationType),
    location_type: p.locationType || 'Directory location · launch unverified',
    source: p.source || 'https://usrowing.org/find-a-club',
    state: e.state || null,
    huc8: e.huc8 || null,
    watershed: e.watershed || null,
    water_body: p.waterBody || null,
    water_type: p.waterType || null,
    tide: p.tidal && /^\d{7}$/.test(p.tideStation || '') ? {
      station: p.tideStation,
      name: p.tideStationName || null,
      zone: p.tideTimeZone || null,
      dock: p.tideDock || null,
      matchSource: p.tideMatchSource || null,
    } : null,
    flags: [],
  };
}

export function adaptClubs(rows = [], enrich = {}) {
  const clubs = rows.filter(isPublicClub).map((c) => adaptClub(c, enrich));
  const perPin = new Map();
  for (const c of clubs) perPin.set(pinKey(c), (perPin.get(pinKey(c)) || 0) + 1);
  for (const c of clubs) if (perPin.get(pinKey(c)) > 1) c.flags.push('shared_pin');
  return clubs;
}

// ---- shared snapshot: colours, connections, sources
// `colors` rows are { clubId, tone, title, reason, trigger, evaluatedAt }. The server's title and reason are
// shown word for word; this map never recalculates a colour.
export function adaptStatus(colors = []) {
  const out = new Map();
  for (const c of colors) {
    if (!c?.clubId) continue;
    out.set(c.clubId, {
      tone: PRAVAEK_TONE[c.tone] || 'unknown',
      source_tone: c.tone,
      title: c.title || 'No current data',
      reason: c.reason || '',
      trigger: c.trigger || null,
      evaluatedAt: c.evaluatedAt || null,
    });
  }
  return out;
}

// Freshness of the whole snapshot. After expiresAt a colour may not be shown as current (Pravaek API rule).
export function snapshotState(meta, now = Date.now()) {
  if (!meta) return 'checking';
  if (meta.failed && !meta.expiresAt) return 'unavailable';
  const exp = Date.parse(meta.expiresAt);
  if (!Number.isFinite(exp) || now >= exp) return 'expired';
  return 'current';
}

// The status to draw for one club right now. Anything but a current snapshot falls back to grey.
export function clubStatus(statusMap, meta, id, now = Date.now()) {
  const state = snapshotState(meta, now);
  const s = statusMap?.get(id);
  if (state !== 'current' || !s) {
    return {
      tone: 'unknown', title: 'No current data', reason: '', trigger: null, evaluatedAt: s?.evaluatedAt || null, state,
      expiredTone: state === 'expired' && s ? s.tone : null,
    };
  }
  return { ...s, state };
}

// A boathouse flag the rowing outlook may use: only a published advisory for this exact club
// (Pravaek trigger "official-advisory"), never rain rules or nearby samples. Same limit as the Outlook map.
export function advisoryFlag(status) {
  if (!status || status.state !== 'current' || status.trigger !== 'official-advisory') return null;
  if (status.tone === 'unknown') return null;
  return { tone: status.tone, label: status.title };
}

// Who stands behind a club's status. No status keeps a safety colour (flag colours removed, Dec 2026):
// a notice a public agency posted for that spot (trigger "official-advisory") is shown as a neutral
// reading that names the agency.
// A status that Pravaek V2's own rules worked out from public data (heavy rain, a nearby bacteria sample)
// becomes a reading in the neutral "context" tone: the colour would be our evaluator's judgment, and the
// client asked that the map never look like it is making the call.
const RULE_DATA = { rain: (c) => c.sourceId === 'noaa-weather', 'public-bacteria': (c) => c.setsColor && c.kind === 'measured' };

export function attributeStatus(s, connections = []) {
  if (!s) return s;
  const list = connections || [];
  if (s.tone === 'unknown') return { ...s, rawTone: 'unknown', agency: false, setBy: null, dataFrom: null };
  if (s.trigger === 'official-advisory') {
    const c = list.find((x) => x.kind === 'official-advisory' && x.setsColor);
    return { ...s, rawTone: s.tone, tone: 'context', agency: true, setBy: c?.sourceName || 'the agency that posted it', setByUrl: c?.sourceUrl || null, dataFrom: null };
  }
  const d = list.find(RULE_DATA[s.trigger] || ((x) => x.setsColor && x.sourceId !== 'noaa-weather'));
  return { ...s, rawTone: s.tone, tone: 'context', agency: false, setBy: 'the map’s rules', dataFrom: d?.sourceName || null, dataUrl: d?.sourceUrl || null };
}

export function adaptConnections(connections = [], sources = []) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const out = new Map();
  for (const c of connections) {
    if (!c?.clubId || !c.sourceId) continue;
    const src = byId.get(c.sourceId) || {};
    if (!out.has(c.clubId)) out.set(c.clubId, []);
    out.get(c.clubId).push({
      sourceId: c.sourceId,
      sourceName: src.name || c.sourceId,
      sourceUrl: src.url || null,
      sourceState: src.state || null,
      sourceCheckedAt: src.lastSuccessAt || src.checkedAt || null,
      station: c.station ?? null,
      kind: c.kind || 'measured',
      scope: c.scope || '',
      setsColor: c.setsColor === true,
      collectedAt: c.collectedAt || null,
      km: Number.isFinite(c.distanceKm) ? c.distanceKm : null,
      waterbody: c.waterbody || null,
      basis: c.basis || null,
    });
  }
  // Colour-eligible links first, then nearest context.
  for (const list of out.values()) list.sort((a, b) => Number(b.setsColor) - Number(a.setsColor) || (a.km ?? 0) - (b.km ?? 0));
  return out;
}

export function adaptSnapshot(snapshot, enrich = {}) {
  if (!snapshot || snapshot.schemaVersion !== '1' || !Array.isArray(snapshot.colors)) throw new Error('Not a v1 snapshot');
  return {
    clubs: Array.isArray(snapshot.clubs) ? adaptClubs(snapshot.clubs, enrich) : null,
    status: adaptStatus(snapshot.colors),
    connections: Array.isArray(snapshot.connections) ? adaptConnections(snapshot.connections, snapshot.sources || []) : null,
    sources: snapshot.sources || null,
    meta: {
      generatedAt: snapshot.generatedAt,
      expiresAt: snapshot.expiresAt,
      refreshAfterSeconds: Math.max(30, Number(snapshot.refreshAfterSeconds) || 60),
      health: snapshot.health || {},
      policy: snapshot.policy || '',
    },
  };
}

// ---- regattas
// Pravaek's /api/regattas uses the Outlook regatta format (it began as a copy of that data) and adds
// organizer-fed events. Organizer venues lack some Outlook fields, so defaults say plainly what is unknown.
// Some organizer events name only a city ("Exact venue not supplied; no map point inferred"). They stay in the
// calendar with `mapped: false`: listed and searchable, never pinned to a guessed spot.
export function adaptRegattas(data) {
  const venues = (data?.venues || []).filter((v) => v?.id).map((v) => ({
    ...v,
    mapped: Number.isFinite(v.lat) && Number.isFinite(v.lng),
    lat: Number.isFinite(v.lat) ? v.lat : null,
    lng: Number.isFinite(v.lng) ? v.lng : null,
    water: v.water || v.name,
    water_basis: v.water_basis || 'city',
    coord_basis: v.coord_basis || null,
    coord_label: v.coord_label || null,
    verification_status: v.verification_status || 'needs review',
    huc8: v.huc8 || null,
    watershed: v.watershed || null,
  }));
  const ids = new Set(venues.map((v) => v.id));
  const seen = new Set();
  const events = (data?.events || []).filter((e) => e?.id && ids.has(e.venue_id) && e.start_date && !seen.has(e.id) && seen.add(e.id)).map((e) => ({
    ...e,
    end_date: e.end_date && e.end_date >= e.start_date ? e.end_date : e.start_date,
    categories: Array.isArray(e.categories) ? e.categories : [],
    event_type: e.event_type || 'regatta',
    sanction_level: e.sanction_level || 'unknown',
    verification_status: e.verification_status || 'needs review',
    data_source: e.data_source || 'not recorded',
  }));
  return { venues, events, built: data?.built || null, organizerSources: data?.organizerSources || [] };
}

// ---- evidence labs
// Pravaek's /api/public-sources returns { sources: [{ id, type, records: [...] }] }. The Outlook evidence layer
// draws one drop per sampling point, so keep the latest dated record per station.
export function latestLabs(publicSources) {
  const best = new Map();
  for (const s of publicSources?.sources || []) {
    for (const r of s.records || []) {
      if (!Number.isFinite(r.lat) || !Number.isFinite(r.lng) || !r.date) continue;
      // A sampling point is its source, name and coordinates. Feeds such as NYC Water Check put a per-sample
      // id in `station`, so that field cannot group samples.
      const key = `${s.id}:${r.name || ''}:${r.lat.toFixed(5)},${r.lng.toFixed(5)}`;
      const prev = best.get(key);
      if (!prev || String(r.date) > String(prev.date)) {
        best.set(key, { id: r.id || key, name: r.name || key, lat: r.lat, lng: r.lng, date: String(r.date).slice(0, 10), parameter: r.parameter || '', raw: r.raw ?? r.value ?? '', unit: r.unit || '', source: r.source || s.url || '', source_type: s.type || s.id });
      }
    }
  }
  return [...best.values()].sort((a, b) => a.id.localeCompare(b.id));
}
