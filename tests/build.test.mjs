// What gets published. Run `npm run build` first (npm run deploy does).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const dist = (p) => new URL(`../dist/${p}`, import.meta.url);
const built = fs.existsSync(dist('index.html'));
const read = (p) => fs.readFileSync(dist(p), 'utf8');
const json = (p) => JSON.parse(read(p));

test('the build exists', { skip: !built && 'run npm run build first' }, () => assert.ok(built));

test('interface files are carried over unchanged, and the rowing outlook is gone', { skip: !built }, () => {
  const src = (p) => fs.readFileSync(new URL(`../app/${p}`, import.meta.url), 'utf8');
  for (const p of ['css/app.css', 'js/conditions.js', 'js/util.js', 'vendor/maplibre-gl.js']) assert.equal(read(p), src(p), p);
  assert.ok(!fs.existsSync(dist('js/outlook.js')), 'the old outlook rules are not published');
  assert.deepEqual(json('data/meta.json').features.filter((f) => f !== 'accounts'), ['conditions']);
  assert.match(read('js/detail.js'), /lightningmaps\.org|elsewhere\(/);
  assert.doesNotMatch(read('js/detail.js') + read('js/pravaek.js'), /weatherbug|lightWeather/i, 'Pravaek’s lightning panel and light-weather check are not used');
});

test('club data is the Pravaek V2 directory, with no test records and no saved colours', { skip: !built }, () => {
  const clubs = json('data/pravaek_clubs.json');
  assert.ok(clubs.length > 1000);
  assert.ok(clubs.every((c) => c.id && c.name && Number.isFinite(c.lat) && Number.isFinite(c.lng) && c.locationType));
  assert.ok(!clubs.some((c) => /test only/i.test(c.name)));
  for (const c of clubs) for (const key of ['tone', 'color', 'status', 'safe']) assert.equal(c[key], undefined, `${c.id} carries a saved ${key}`);
  assert.equal(new Set(clubs.map((c) => c.id)).size, clubs.length);
});

test('regattas: every event has a venue and sane dates; no contact details', { skip: !built }, () => {
  const r = json('data/regattas.json');
  const ids = new Set(r.venues.map((v) => v.id));
  for (const e of r.events) {
    assert.ok(ids.has(e.venue_id), `${e.id} has no venue`);
    assert.ok(!e.end_date || e.start_date <= e.end_date, `${e.id} ends before it starts`);
  }
  const text = read('data/regattas.json') + read('data/regattas.csv');
  assert.doesNotMatch(text, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
});

test('the Worker config is a new, separate SPA deployment', () => {
  const cfg = fs.readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  const w = JSON.parse(cfg);
  assert.equal(w.name, 'rowing-conditions');
  assert.ok(!['rowing-v2-outlook', 'rowing-outlook', 'rowing-water-map', 'rowing-water-map-v3'].includes(w.name));
  assert.equal(w.assets.not_found_handling, 'single-page-application');
  assert.deepEqual(w.assets.run_worker_first, ['/api/*']);
  assert.equal(w.assets.directory, 'dist');
});

test('the page loads nothing from the Outlook production site at runtime', { skip: !built }, () => {
  const all = ['index.html', 'js/main.js', 'js/map.js', 'js/detail.js', 'js/data.js', 'js/config.js', 'js/pravaek.js', 'sw.js', '_headers'].map(read).join('\n');
  assert.doesNotMatch(all, /rowing-outlook\.rowing-water-map|rowing-water-map\.rowing-water-map\.workers\.dev|rowing-v2-outlook\./);
  assert.match(read('_headers'), /X-Robots-Tag: noindex/);
  assert.match(read('_headers'), /frame-ancestors 'self' https:\/\/rowersforwater\.org https:\/\/www\.rowersforwater\.org https:\/\/\*\.squarespace\.com/, 'only the client site may frame the map');
});
