// The Pravaek V2 -> Outlook adapter. Pure functions, so no browser is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { adaptClubs, adaptConnections, adaptRegattas, adaptSnapshot, adaptStatus, advisoryFlag, attributeStatus, clubKind, clubStatus, isPublicClub, latestLabs, locationQuality, snapshotState } from '../app/js/adapter.js';

const NOW = Date.parse('2026-11-20T22:00:00Z');
const meta = (ageS = 10) => ({ generatedAt: new Date(NOW - ageS * 1000).toISOString(), expiresAt: new Date(NOW - ageS * 1000 + 120000).toISOString() });

test('Pravaek tones map onto Outlook tones, and unknown stays grey', () => {
  const s = adaptStatus([
    { clubId: 'a', tone: 'green', title: 'Green · public station', reason: 'r', trigger: 'public-bacteria' },
    { clubId: 'b', tone: 'amber', title: 'Amber', reason: 'r', trigger: 'rain' },
    { clubId: 'c', tone: 'red', title: 'Red', reason: 'r', trigger: 'rain' },
    { clubId: 'd', tone: 'unknown', title: 'Grey', reason: 'r', trigger: 'missing' },
    { clubId: 'e', tone: 'purple', title: '?', reason: 'r' },
  ]);
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map((id) => s.get(id).tone), ['ok', 'caution', 'avoid', 'unknown', 'unknown']);
  assert.equal(s.get('a').title, 'Green · public station', 'the server title is kept word for word');
});

test('a colour is shown only while its snapshot is current', () => {
  const s = adaptStatus([{ clubId: 'a', tone: 'green', title: 'Green', reason: 'r' }]);
  assert.equal(clubStatus(s, meta(10), 'a', NOW).tone, 'ok');
  assert.equal(clubStatus(s, meta(10), 'a', NOW).state, 'current');
  // 2 minutes after generation the snapshot expires: grey, and the old tone is only remembered as expired
  const old = clubStatus(s, meta(121), 'a', NOW);
  assert.equal(old.tone, 'unknown');
  assert.equal(old.state, 'expired');
  assert.equal(old.expiredTone, 'ok');
  assert.equal(clubStatus(s, null, 'a', NOW).state, 'checking');
  assert.equal(clubStatus(new Map(), { failed: true }, 'a', NOW).state, 'unavailable');
  assert.equal(snapshotState({ expiresAt: 'not a date' }, NOW), 'expired');
});

test('only a current official advisory reaches the rowing outlook', () => {
  const s = adaptStatus([
    { clubId: 'flag', tone: 'red', title: 'Red', reason: 'CRWA red flag', trigger: 'official-advisory' },
    { clubId: 'rain', tone: 'red', title: 'Red', reason: 'Rain ≥ 1.0 in', trigger: 'rain' },
  ]);
  assert.deepEqual(advisoryFlag(clubStatus(s, meta(), 'flag', NOW)), { tone: 'avoid', label: 'Red' });
  assert.equal(advisoryFlag(clubStatus(s, meta(), 'rain', NOW)), null, 'rain rules are not a boathouse flag');
  assert.equal(advisoryFlag(clubStatus(s, meta(200), 'flag', NOW)), null, 'an expired flag is not used');
});

test('clubs: test fixtures dropped, location type kept, shared pins found, enrichment applied', () => {
  const rows = [
    { id: 'usrowing-1', name: 'Riverside University Crew', lat: 42.1, lng: -71.1, locationType: 'Directory location · launch unverified', source: 'https://usrowing.org/find-a-club' },
    { id: 'usrowing-2', name: 'Union Boat Club', lat: 42.1, lng: -71.1, locationType: 'Named boathouse · CRWA station map', waterBody: 'Charles River', waterType: 'fresh' },
    { id: 'usrowing-3', name: 'Bay Masters', lat: 37.4, lng: -122.1, locationType: 'Directory location · launch unverified', tidal: true, tideStation: '9414523', tideStationName: 'Redwood City', tideTimeZone: 'America/Los_Angeles' },
    { id: 'club-x', name: 'Trial Checklist Club (TEST ONLY)', lat: 42.36, lng: -71.08, locationType: 'Admin-verified launch / dock' },
    { id: 'bad', name: 'No coords', lat: null, lng: -71 },
  ];
  const clubs = adaptClubs(rows, { 'usrowing-2': { state: 'MA', huc8: '01090001', watershed: 'Charles', kind: 'club' } });
  assert.deepEqual(clubs.map((c) => c.id), ['usrowing-1', 'usrowing-2', 'usrowing-3']);
  const [a, b, c] = clubs;
  assert.equal(a.location_quality, 'directory');
  assert.equal(b.location_quality, 'boathouse');
  assert.equal(b.location_type, 'Named boathouse · CRWA station map');
  assert.equal(b.state, 'MA');
  assert.equal(b.watershed, 'Charles');
  assert.equal(a.state, null, 'missing enrichment stays missing');
  assert.equal(a.kind, 'college');
  assert.equal(c.kind, 'masters');
  assert.ok(a.flags.includes('shared_pin') && b.flags.includes('shared_pin'));
  assert.deepEqual(c.tide, { station: '9414523', name: 'Redwood City', zone: 'America/Los_Angeles', dock: null, matchSource: null });
  assert.equal(b.tide, null);
  assert.equal(isPublicClub({ id: 'x', name: 'X', lat: 1, lng: 2, waterBody: 'Charles River (test location only)' }), false);
  assert.equal(locationQuality(undefined), 'directory');
  assert.equal(clubKind('Holy Spirit Prep'), 'school');
});

test('connections keep kind, scope and eligibility apart, colour-eligible first', () => {
  const sources = [{ id: 'charles', name: 'CRWA flags', url: 'https://crwa-flagging.herokuapp.com/flags', state: 'stale' }];
  const m = adaptConnections([
    { clubId: 'a', sourceId: 'nyc-water-check', station: 'x', kind: 'measured', scope: 'nearby context only', setsColor: false, collectedAt: '2026-10-01', distanceKm: 3 },
    { clubId: 'a', sourceId: 'charles', station: 'Union Boat Club', kind: 'official-advisory', scope: 'named location', setsColor: true },
  ], sources);
  const list = m.get('a');
  assert.equal(list[0].sourceId, 'charles');
  assert.equal(list[0].sourceName, 'CRWA flags');
  assert.equal(list[0].sourceState, 'stale');
  assert.equal(list[1].setsColor, false);
  assert.equal(list[1].km, 3);
  assert.equal(list[1].sourceName, 'nyc-water-check', 'an unknown source keeps its id, never a made-up name');
});

test('a whole v1 snapshot adapts, and anything else is refused', () => {
  const snap = adaptSnapshot({
    schemaVersion: '1', generatedAt: '2026-11-20T22:00:00Z', expiresAt: '2026-11-20T22:02:00Z', refreshAfterSeconds: 60,
    clubs: [{ id: 'usrowing-9', name: 'A', lat: 40, lng: -75, locationType: 'Directory location · launch unverified' }],
    colors: [{ clubId: 'usrowing-9', tone: 'unknown', title: 'Grey', reason: 'No usable club bacteria result', trigger: 'missing' }],
    connections: [], sources: [], health: { conditions: 'available' },
  });
  assert.equal(snap.clubs.length, 1);
  assert.equal(snap.status.get('usrowing-9').tone, 'unknown');
  assert.equal(snap.meta.refreshAfterSeconds, 60);
  assert.throws(() => adaptSnapshot({ schemaVersion: '2', colors: [] }));
  assert.throws(() => adaptSnapshot({ error: 'Shared data temporarily unavailable' }));
});

test('regattas: organizer events without a map point are kept, never pinned', () => {
  const r = adaptRegattas({
    venues: [
      { id: 'charles', name: 'Charles River', city: 'Boston', state: 'MA', lat: 42.3, lng: -71.07, water_basis: 'usual', coord_basis: 'OpenStreetMap way/1' },
      { id: 'okc', name: 'Oklahoma City, Okla.', city: 'Oklahoma City', state: 'OK', lat: null, lng: null, water: null, verification_status: 'Exact venue not supplied; no map point inferred' },
    ],
    events: [
      { id: 'hocr', name: 'HOCR', venue_id: 'charles', start_date: '2027-10-16', end_date: '2027-10-17', categories: ['Masters'] },
      { id: 'cyc', name: 'Central Youth', venue_id: 'okc', start_date: '2027-04-30', end_date: '2027-05-02' },
      { id: 'orphan', name: 'Nowhere', venue_id: 'missing', start_date: '2027-01-01' },
      { id: 'hocr', name: 'duplicate', venue_id: 'charles', start_date: '2027-10-16' },
    ],
  });
  assert.deepEqual(r.events.map((e) => e.id), ['hocr', 'cyc']);
  const okc = r.venues.find((v) => v.id === 'okc');
  assert.equal(okc.mapped, false);
  assert.equal(okc.water, 'Oklahoma City, Okla.');
  assert.equal(r.venues.find((v) => v.id === 'charles').mapped, true);
  assert.deepEqual(r.events[1].categories, []);
  assert.equal(r.events[1].end_date, '2027-05-02');
});

test('labs: one drop per sampling point, the latest sample wins, per-sample ids do not split points', () => {
  const labs = latestLabs({ sources: [{ id: 'nyc-water-check', type: 'nyc', records: [
    { id: 'n1', station: 'uuid-1', name: 'Brighton Beach', lat: 40.5739, lng: -73.9625, date: '2026-09-01', parameter: 'Enterococci', raw: '10', unit: 'MPN/100 mL' },
    { id: 'n2', station: 'uuid-2', name: 'Brighton Beach', lat: 40.5739, lng: -73.9625, date: '2026-10-01', parameter: 'Enterococci', raw: '<10', unit: 'MPN/100 mL' },
    { id: 'n3', station: 'uuid-3', name: 'Coney Island', lat: 40.57, lng: -73.98, date: '2026-10-01', parameter: 'Enterococci', raw: '20' },
    { id: 'n4', name: 'No coords', date: '2026-10-01' },
  ] }] });
  assert.equal(labs.length, 2);
  assert.equal(labs.find((l) => l.name === 'Brighton Beach').date, '2026-10-01');
  assert.equal(labs.find((l) => l.name === 'Brighton Beach').raw, '<10');
});

test('only an agency flag keeps its colour; Pravaek rule results become neutral readings with their data source', () => {
  const s = adaptStatus([
    { clubId: 'oc', tone: 'green', title: 'Green · public station', reason: 'Green - meets state standards', trigger: 'official-advisory' },
    { clubId: 'rain', tone: 'red', title: 'Red', reason: 'Rain ≥ 1.0 in / 24 h', trigger: 'rain' },
    { clubId: 'lab', tone: 'green', title: 'Green · public station', reason: 'E. coli 32', trigger: 'public-bacteria' },
    { clubId: 'none', tone: 'unknown', title: 'No current data', trigger: 'missing' },
  ]);
  const conns = adaptConnections([
    { clubId: 'oc', sourceId: 'orange-county', kind: 'official-advisory', setsColor: true },
    { clubId: 'lab', sourceId: 'bacteria-alert', kind: 'measured', setsColor: true },
    { clubId: 'lab', sourceId: 'noaa-weather', kind: 'weather', setsColor: true },
    { clubId: 'rain', sourceId: 'noaa-weather', kind: 'weather', setsColor: true },
  ], [{ id: 'orange-county', name: 'Orange County Health Care Agency' }, { id: 'bacteria-alert', name: 'USGS BacteriaALERT' }, { id: 'noaa-weather', name: 'NOAA / National Weather Service' }]);
  const at = (id) => attributeStatus(clubStatus(s, meta(), id, NOW), conns.get(id));
  assert.equal(at('oc').tone, 'ok');
  assert.equal(at('oc').agency, true);
  assert.equal(at('oc').setBy, 'Orange County Health Care Agency');
  assert.equal(at('rain').tone, 'context');
  assert.equal(at('rain').rawTone, 'avoid');
  assert.equal(at('rain').dataFrom, 'NOAA / National Weather Service');
  assert.equal(at('lab').tone, 'context');
  assert.equal(at('lab').dataFrom, 'USGS BacteriaALERT');
  assert.equal(at('none').tone, 'unknown');
  assert.equal(advisoryFlag(at('oc')).label, 'Green · public station', 'the agency flag still reaches the conditions block');
  assert.equal(advisoryFlag(at('lab')), null);
});

test('the live snapshot never replaces the bundled club list: Pravaek’s live club records were test edits', () => {
  const src = fs.readFileSync(new URL('../app/js/data.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /store\.clubs\s*=\s*snap/);
});
