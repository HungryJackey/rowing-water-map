#!/usr/bin/env node
// Build dist/, the folder the Worker serves. Run: npm run build   (no network needed)
//
// Copies app/ (the Outlook interface plus the merged-map modules) and writes the data files the app loads
// from the saved inputs in data/ (refresh them with `npm run data`). Like the Outlook build, it stops on
// anything that should never be published.
//
// Options:
//   --public   allow search engines. The default keeps this prototype out of search results (noindex).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { adaptRegattas, isPublicClub } from '../app/js/adapter.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'app');
const DIST = path.join(ROOT, 'dist');
const PUBLIC = process.argv.includes('--public');
const MAX_FILE_BYTES = 25 * 1024 * 1024; // Cloudflare's limit for one asset

const fail = (msg) => { console.error(`BUILD FAILED: ${msg}`); process.exit(1); };
const readJSON = async (rel) => JSON.parse(await fs.readFile(path.join(ROOT, rel), 'utf8'));
const write = (rel, text) => fs.writeFile(path.join(DIST, rel), text);
const writeJSON = (rel, data) => write(rel, JSON.stringify(data));

await fs.rm(DIST, { recursive: true, force: true });
await fs.cp(APP, DIST, { recursive: true, filter: (src) => !path.basename(src).startsWith('.') });

// ---- data
const clubs = (await readJSON('data/pravaek/clubs.base.json')).filter(isPublicClub);
const enrich = await readJSON('data/outlook/club_enrichment.json');
const regattasRaw = await readJSON('data/pravaek/regattas.json');
const conditions = await readJSON('data/pravaek/conditions.json');
const labs = await readJSON('data/pravaek/labs.json');
const scorecard = await readJSON('data/pravaek/scorecard.json');
const sources = await readJSON('data/sources.json');
const { events, venues } = adaptRegattas(regattasRaw);
if (clubs.length < 100) fail(`only ${clubs.length} clubs`);
if (!events.length || !venues.length) fail('no regattas');

// Ship only the enrichment rows for clubs in the directory.
const enrichShipped = Object.fromEntries(clubs.filter((c) => enrich[c.id]).map((c) => [c.id, enrich[c.id]]));

await writeJSON('data/pravaek_clubs.json', clubs);
await writeJSON('data/club_enrichment.json', enrichShipped);
await writeJSON('data/regattas.json', { events: regattasRaw.events, venues: regattasRaw.venues, built: regattasRaw.built || null, source: regattasRaw.source || null });
await writeJSON('data/scorecard.json', scorecard);
await writeJSON('data/evidence_snapshot.json', {
  snapshot_of: 'Pravaek V2 API (/api/conditions and /api/public-sources)',
  checked_at: conditions.checked_at,
  stations: conditions.stations,
  measurements: conditions.measurements,
  labs,
  policy: 'Context only; no automatic club status assignment',
});

// Regatta table for the team, in the Outlook CSV columns.
const csvCell = (v) => {
  const s = Array.isArray(v) ? v.join('; ') : v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const venueById = new Map(venues.map((v) => [v.id, v]));
const cols = ['event_id', 'name', 'start_date', 'end_date', 'event_type', 'championship', 'sanction_level', 'categories', 'course', 'host', 'entry_deadline', 'public_url', 'status', 'venue_id', 'venue', 'water', 'water_basis', 'city', 'state', 'lat', 'lng', 'coord_basis', 'coord_licence', 'huc8', 'watershed', 'data_source', 'verification_status', 'notes'];
const rows = events.map((e) => {
  const v = venueById.get(e.venue_id);
  return {
    event_id: e.id, name: e.name, start_date: e.start_date, end_date: e.end_date, event_type: e.event_type, championship: e.championship ? 'True' : 'False',
    sanction_level: e.sanction_level, categories: e.categories, course: e.course, host: e.host, entry_deadline: e.entry_deadline, public_url: e.public_url, status: e.status,
    venue_id: v.id, venue: v.name, water: v.water, water_basis: v.water_basis, city: v.city, state: v.state, lat: v.lat, lng: v.lng, coord_basis: v.coord_basis,
    coord_licence: /^openstreetmap/i.test(v.coord_basis || '') ? '© OpenStreetMap contributors, ODbL' : '', huc8: v.huc8, watershed: v.watershed,
    data_source: e.data_source, verification_status: e.verification_status, notes: e.notes,
  };
});
await write('data/regattas.csv', [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n') + '\n');

const meta = {
  built: new Date().toISOString().slice(0, 10),
  data_refreshed: sources.refreshed_at,
  regattas_built: regattasRaw.built || null,
  clubs: clubs.length,
  regattas: events.length,
  venues: venues.length,
  club_source: 'pravaek',
  pravaek_site: sources.pravaek_site,
  evidence_checked_at: conditions.checked_at,
  visibility: PUBLIC ? 'public' : 'unlisted',
  // 'accounts': the sign-in and admin prototype (app/js/account.js). ACCOUNTS_PROTOTYPE=0 leaves it out.
  features: ['conditions', ...(process.env.ACCOUNTS_PROTOTYPE === '0' ? [] : ['accounts'])],
};
await writeJSON('data/meta.json', meta);

// ---- headers and search engines
let headers = await fs.readFile(path.join(ROOT, 'deploy/headers.txt'), 'utf8');
if (PUBLIC) headers = headers.replace('  X-Robots-Tag: noindex\n', '');
else await write('robots.txt', 'User-agent: *\nDisallow: /\n');
await write('_headers', headers);

// ---- the offline list must match what is really there
const sw = await fs.readFile(path.join(DIST, 'sw.js'), 'utf8');
const block = sw.match(/const PRECACHE = \[(.*?)\];/s);
if (!block) fail('PRECACHE list not found in sw.js');
const listed = new Set([...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((p) => p !== './'));
for (const p of listed) await fs.access(path.join(DIST, p)).catch(() => fail(`offline list names a missing file: ${p}`));
for (const f of await fs.readdir(path.join(DIST, 'js'))) if (!listed.has(`js/${f}`)) fail(`app code missing from the offline list: js/${f}`);

// ---- safety checks on what is about to be published
const all = [];
const walk = async (dir) => {
  for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) await walk(p); else all.push(p);
  }
};
await walk(DIST);
for (const p of all) {
  const { size } = await fs.stat(p);
  if (size > MAX_FILE_BYTES) fail(`${path.relative(DIST, p)} is too large for Cloudflare`);
}
for (const name of ['pravaek_clubs.json', 'regattas.json', 'regattas.csv', 'evidence_snapshot.json']) {
  const found = (await fs.readFile(path.join(DIST, 'data', name), 'utf8')).match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi);
  if (found) fail(`data/${name} contains an email address: ${found.slice(0, 3).join(', ')}`);
}
if (/TEST ONLY/i.test(await fs.readFile(path.join(DIST, 'data/pravaek_clubs.json'), 'utf8'))) fail('a test club reached the club list');

// ---- a new version name on every build, so installed copies replace their saved files
const digest = crypto.createHash('sha256');
for (const p of all.filter((x) => path.basename(x) !== 'sw.js').sort()) {
  digest.update(path.relative(DIST, p));
  digest.update(await fs.readFile(p));
}
const version = `r4hw-cond-${digest.digest('hex').slice(0, 10)}`;
if (!sw.includes("const VERSION = 'r4hw-v1';")) fail('version line not found in sw.js');
await write('sw.js', sw.replace("const VERSION = 'r4hw-v1';", `const VERSION = '${version}';`));

let bytes = 0;
for (const p of all) bytes += (await fs.stat(p)).size;
console.log(`Built dist/: ${all.length} files, ${(bytes / 1e6).toFixed(1)} MB, version ${version}`);
console.log(`Clubs ${clubs.length} (Pravaek V2 directory, ${Object.keys(enrichShipped).length} enriched). Regattas ${events.length} at ${venues.length} venues. Labs ${labs.length}. Search engines: ${PUBLIC ? 'allowed' : 'blocked'}. Conditions block: on, no rowing call.`);
