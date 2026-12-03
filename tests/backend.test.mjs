// The scheduled job's own pieces: the stand-ins for Cloudflare D1 and R2, the batched rain rule, and the
// snapshot timing. (The full job needs the network; run `node backend/publish.mjs --to local` for that.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildBackend } from '../backend/build.mjs';
import { bucketShim, colorsOf, EXPIRES_MS, kvStore, loadState, rainRecord, recordsDB, REFRESH_SECONDS, scheduleSnapshot, stateOf } from '../backend/publish.mjs';

test('the backend builds, and the Pravaek bundle loads with a fetch handler', async () => {
  await buildBackend();
  const mod = await import(new URL('../backend/.build/pravaek-server.mjs', import.meta.url).href);
  assert.equal(typeof mod.default.fetch, 'function');
  assert.ok(fs.existsSync(new URL('../backend/.build/rfw/seed.js', import.meta.url)));
});

test('the records table behaves like the D1 queries Pravaek’s public routes make', async () => {
  const db = recordsDB();
  await db.prepare('INSERT INTO records (kind,id,data) VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('publicImports', 'a', '{"x":1}').run();
  await db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('publicImports', 'a', '{"x":2}').run();
  await db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?)').bind('publicImports', 'b', '{"x":3}').run();
  await assert.rejects(db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?)').bind('publicImports', 'b', '{}').run(), /UNIQUE/);
  assert.deepEqual((await db.prepare('SELECT data FROM records WHERE kind = ?').bind('publicImports').all()).results, [{ data: '{"x":2}' }, { data: '{"x":3}' }]);
  assert.deepEqual((await db.prepare('SELECT id FROM records WHERE kind=?').bind('publicImports').all()).results, [{ id: 'a' }, { id: 'b' }]);
  assert.deepEqual(await db.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind('publicImports', 'b').first(), { data: '{"x":3}' });
  await db.prepare('DELETE FROM records WHERE kind=? AND id=?').bind('publicImports', 'a').run();
  assert.equal(await db.prepare('SELECT data FROM records WHERE kind = ? AND id = ?').bind('publicImports', 'a').first(), null);
  // Member and sign-in tables don't exist in this copy, and asking for them fails loudly.
  await assert.rejects(db.prepare('SELECT * FROM club_members WHERE email=?').bind('x').all(), /Unsupported/);
});

test('the bucket keeps only what the collector reads back', async () => {
  const b = bucketShim();
  await b.put('conditions/latest.json', '{"stations":[]}');
  await b.put('conditions/history/2026-11-24.json', '{"big":true}');
  assert.deepEqual(await (await b.get('conditions/latest.json')).json(), { stations: [] });
  assert.equal(await b.get('conditions/history/2026-11-24.json'), null);
});

test('rain: Pravaek’s thresholds and 48-hour hold, from a batched NOAA sample', () => {
  const now = Date.parse('2026-11-24T21:00:00Z');
  const club = { id: 'c', lat: 40, lng: -75 };
  const sample = (hours, mm, at = Date.parse('2026-11-24T20:00:00Z')) => ({ value: String(mm), attributes: { idp_subset: `conus_QPE_${hours}H`, idp_validendtime: at } });
  const heavy = rainRecord(club, sample(24, 30), sample(48, 32), null, now);
  assert.ok(heavy.rain.rain24 > 1);
  assert.equal(heavy.rain.redUntil, '2026-11-26T20:00:00.000Z');
  const later = rainRecord(club, sample(24, 2), sample(48, 32), heavy, now + 3600e3);
  assert.equal(later.rain.redUntil, '2026-11-26T20:00:00.000Z', 'the hold survives a drier hour');
  const moved = rainRecord({ ...club, lat: 41 }, sample(24, 2), sample(48, 2), heavy, now);
  assert.equal(moved.rain.redUntil, null, 'a club that moved starts fresh');
  const old = rainRecord(club, sample(24, 30, now - 4 * 3600e3), null, null, now);
  assert.equal(old.rain.rain24, null, 'readings older than 3 hours are no data');
  assert.deepEqual(old.errors, ['Rainfall unavailable']);
});

test('snapshot timing fits a 30-minute job, and colours are the snapshot without directory and connections', () => {
  const snap = { schemaVersion: '1', generatedAt: '2026-11-24T21:00:00.000Z', refreshAfterSeconds: 60, expiresAt: '2026-11-24T21:02:00.000Z', clubs: [1], colors: [2], connections: [3], sources: [], health: {}, policy: 'Expired snapshots must not be presented as current.' };
  const s = scheduleSnapshot(snap);
  assert.equal(Date.parse(s.expiresAt) - Date.parse(s.generatedAt), EXPIRES_MS);
  assert.equal(s.refreshAfterSeconds, REFRESH_SECONDS);
  assert.match(s.policy, /^Expired snapshots must not be presented as current\. This copy is rebuilt/);
  const c = colorsOf(s);
  assert.deepEqual(Object.keys(c).sort(), ['colors', 'expiresAt', 'generatedAt', 'health', 'policy', 'refreshAfterSeconds', 'schemaVersion', 'sources']);
});

test('saved state: one value per import source, written only when it changed', async () => {
  const rows = new Map([['publicImports\u0000a', '{"v":1}'], ['publicImports\u0000b', '{"v":2}'], ['weatherSnapshots\u0000c', '{}']]);
  const first = stateOf(rows, {}, { 'conditions/latest.json': '{}' }, { organizersAt: 'x' });
  assert.deepEqual(first.map((p) => p.key), ['imports:a', 'imports:b', 'state']);
  const kv = Object.fromEntries(first.map((p) => [p.key, p.value]));
  const { records, importText, saved } = await loadState({ get: async (k) => kv[k] ?? null });
  assert.deepEqual([...records], [...rows].sort((x, y) => (x[0].startsWith('weather') ? -1 : y[0].startsWith('weather') ? 1 : 0)));
  assert.deepEqual(saved.memo, { organizersAt: 'x' });
  records.set('publicImports\u0000b', '{"v":3}');
  assert.deepEqual(stateOf(records, importText, {}, {}).map((p) => p.key), ['imports:b', 'state']);
});

test('KV over Cloudflare’s REST API: reads one value, writes all pairs in one bulk request', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', auth: init.headers?.Authorization, body: init.body });
    if (String(url).endsWith('/values/state')) return new Response('{"version":2}');
    if (String(url).includes('/values/')) return new Response('', { status: 404 });
    return Response.json({ success: true });
  };
  try {
    const kv = kvStore({ CLOUDFLARE_ACCOUNT_ID: 'acc', CLOUDFLARE_API_TOKEN: 'tok', KV_NAMESPACE_ID: 'ns' });
    assert.equal(await kv.get('state'), '{"version":2}');
    assert.equal(await kv.get('imports:king-county'), null);
    await kv.putMany([{ key: 'snapshot', value: '{}' }]);
  } finally { globalThis.fetch = realFetch; }
  assert.equal(calls[1].url, 'https://api.cloudflare.com/client/v4/accounts/acc/storage/kv/namespaces/ns/values/imports%3Aking-county');
  assert.deepEqual([calls[2].method, calls[2].url, calls[2].auth, calls[2].body], ['PUT', 'https://api.cloudflare.com/client/v4/accounts/acc/storage/kv/namespaces/ns/bulk', 'Bearer tok', '[{"key":"snapshot","value":"{}"}]']);
  assert.throws(() => kvStore({}), /CLOUDFLARE_ACCOUNT_ID/);
});

test('the vendored code differs from Pravaek’s only in its contact address', () => {
  const dir = new URL('../backend/pravaek/', import.meta.url);
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const src = fs.readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(src, /rowing-boathouse-view-v2/, f);
  }
  assert.match(fs.readFileSync(new URL('../backend/NOTICE.md', import.meta.url), 'utf8'), /01bcbafad306131411581291cbfd1be10997db04/);
});
