#!/usr/bin/env node
// Save the inputs the build needs into data/. Run: npm run data   (needs the network for the live parts)
//
//   data/pravaek/clubs.base.json   Pravaek V2 bundled club directory   <- backend/pravaek/clubs.json
//   data/pravaek/scorecard.json    Pravaek V2 scorecard draft           <- backend/pravaek/scorecard.js
//   data/pravaek/regattas.json     Pravaek V2 regatta calendar          <- /api/regattas (else backend/pravaek/regattas-snapshot.json)
//   data/pravaek/conditions.json   Pravaek V2 stations + measurements   <- /api/conditions
//   data/pravaek/labs.json         latest public lab sample per station <- /api/public-sources?source=<id>
//   data/outlook/club_enrichment.json  state, HUC8 watershed, type guess by club id <- ../rowers-for-water-app/data/clubs.json
//                                      (kept as is when that folder isn't next to this one)
//
// The /api/ routes are Pravaek V2's, run in this process from backend/ (the same code the scheduled job runs),
// so this needs the network but not Pravaek's site. The app ships these files as a saved copy and always
// tries the current published data first.
// Colours are never saved: a status may only be shown while its live snapshot is current.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isPublicClub, latestLabs } from '../app/js/adapter.js';
import { bucketShim, fileStore, loadState, localOut, openBackend, recordsDB } from '../backend/publish.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAPSTONE = path.resolve(ROOT, '..');
const PRAVAEK_SRC = path.join(ROOT, 'backend', 'pravaek');
const OUTLOOK_DATA = path.join(CAPSTONE, 'rowers-for-water-app', 'data');
const PRAVAEK = 'Pravaek V2 server code in backend/pravaek, run locally';

const out = (rel, data) => fs.writeFile(path.join(ROOT, 'data', rel), JSON.stringify(data, null, 0) + '\n');
const readJSON = async (p) => JSON.parse(await fs.readFile(p, 'utf8'));
const log = (...a) => console.log(...a);

// Start from the last local publish run's memory (backend/out/state.json), if there is one.
const { records, saved } = await loadState(fileStore(localOut));
const backend = await openBackend({ db: recordsDB(records), bucket: bucketShim(saved.bucket || {}) });
async function live(route) {
  return JSON.parse(await backend.call(route));
}

const record = { refreshed_at: new Date().toISOString(), pravaek_site: PRAVAEK, files: {} };
await fs.mkdir(path.join(ROOT, 'data/pravaek'), { recursive: true });
await fs.mkdir(path.join(ROOT, 'data/outlook'), { recursive: true });

// Clubs: Pravaek's own bundled base directory (the one its server merges overrides onto).
const clubs = (await readJSON(path.join(PRAVAEK_SRC, 'clubs.json'))).filter(isPublicClub);
await out('pravaek/clubs.base.json', clubs);
record.files['pravaek/clubs.base.json'] = { from: 'backend/pravaek/clubs.json', count: clubs.length };
log(`clubs: ${clubs.length} from the Pravaek source`);

// Scorecard: Pravaek's module, read as data.
const sc = await import(pathToFileURL(path.join(PRAVAEK_SRC, 'scorecard.js')).href);
await out('pravaek/scorecard.json', { version: sc.SCORECARD_VERSION, tiers: sc.SCORECARD_TIERS, areas: sc.SCORECARD_AREAS.map(({ id, name, icon, tiers }) => ({ id, name, icon, tiers })) });
record.files['pravaek/scorecard.json'] = { from: 'backend/pravaek/scorecard.js', version: sc.SCORECARD_VERSION };

// Regattas: live calendar, else the copy in the Pravaek source.
try {
  const r = await live('/api/regattas');
  await out('pravaek/regattas.json', { events: r.events, venues: r.venues, built: new Date().toISOString().slice(0, 10), source: 'Pravaek V2 /api/regattas (backend/pravaek)', organizerSources: (r.organizerSources || []).map(({ id, name, url, lastSuccessAt }) => ({ id, name, url, lastSuccessAt })) });
  record.files['pravaek/regattas.json'] = { from: '/api/regattas', events: r.events.length, venues: r.venues.length };
} catch (err) {
  const r = await readJSON(path.join(PRAVAEK_SRC, 'regattas-snapshot.json'));
  await out('pravaek/regattas.json', r);
  record.files['pravaek/regattas.json'] = { from: 'backend/pravaek/regattas-snapshot.json', note: `live failed: ${err.message}`, events: r.events.length };
}
log('regattas:', record.files['pravaek/regattas.json']);

// Conditions: stations and measurements, the Outlook evidence layer's format.
try {
  const c = await live('/api/conditions');
  await out('pravaek/conditions.json', { checked_at: c.checked_at || c.served_at || null, stations: c.stations || [], measurements: c.measurements || [] });
  record.files['pravaek/conditions.json'] = { from: '/api/conditions', stations: (c.stations || []).length, measurements: (c.measurements || []).length };
} catch (err) {
  record.files['pravaek/conditions.json'] = { note: `live failed, previous copy kept: ${err.message}` };
}
log('conditions:', record.files['pravaek/conditions.json']);

// Labs: one request per public import source in the shared catalog, latest sample per station.
try {
  const snap = await live('/api/v1/connections', 90000);
  const ids = (snap.sources || []).filter((s) => !['overflow reports', 'rainfall', 'official-advisory', 'measured and model estimates', 'observations and forecast', 'predicted', 'measured'].includes(s.type)).map((s) => s.id);
  const got = [];
  for (const id of ids) {
    try { got.push(...(await live(`/api/public-sources?source=${encodeURIComponent(id)}`, 30000)).sources || []); } catch { /* one source down does not stop the rest */ }
  }
  const labs = latestLabs({ sources: got });
  await out('pravaek/labs.json', labs);
  record.files['pravaek/labs.json'] = { from: `/api/public-sources (${got.length} of ${ids.length} sources)`, stations: labs.length };
} catch (err) {
  record.files['pravaek/labs.json'] = { note: `live failed, previous copy kept: ${err.message}` };
}
log('labs:', record.files['pravaek/labs.json']);

// Enrichment from the Outlook data build: fields Pravaek does not record. Only when that folder is present.
try {
  const outlookClubs = await readJSON(path.join(OUTLOOK_DATA, 'clubs.json'));
  const enrich = {};
  for (const c of outlookClubs) enrich[c.id] = { state: c.state || null, huc8: c.huc8 || null, watershed: c.watershed || null, kind: c.kind || null };
  await out('outlook/club_enrichment.json', enrich);
  const matched = clubs.filter((c) => enrich[c.id]).length;
  record.files['outlook/club_enrichment.json'] = { from: 'rowers-for-water-app/data/clubs.json', records: Object.keys(enrich).length, matched_pravaek_clubs: matched };
  log(`enrichment: ${matched} of ${clubs.length} Pravaek clubs matched by id`);
} catch {
  record.files['outlook/club_enrichment.json'] = { note: 'rowers-for-water-app not next to this folder; saved copy kept' };
  log('enrichment: saved copy kept');
}
await backend.close();

await out('sources.json', record);
log('Saved data/. Now run: npm run build');
