// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { esc, safeUrl, stationSignal, measurementTone, labTone, rainWindow, rainByDay, regattaPhase, fmtDateRange, daysUntil, icsFor, normalizeFlood, fmtWhen, HOUR, DAY } from '../app/js/util.js';

const NOW = Date.parse('2026-11-03T20:00:00Z');
const ago = (h) => new Date(NOW - h * HOUR).toISOString();

test('a fresh published flag keeps its colour', () => {
  assert.equal(stationSignal({ color: 'green', original_rating: 'Blue flag', observed_at: ago(2) }, NOW).tone, 'ok');
  assert.equal(stationSignal({ color: 'red', original_rating: 'Red flag', observed_at: ago(2) }, NOW).tone, 'avoid');
  assert.equal(stationSignal({ color: 'yellow', original_rating: 'Yellow', observed_at: ago(2) }, NOW).tone, 'caution');
});

test('grey is never green: a stale or missing advisory falls to unknown', () => {
  assert.equal(stationSignal({ color: 'green', original_rating: 'Blue flag', observed_at: ago(29) }, NOW).tone, 'unknown');
  assert.equal(stationSignal({ color: 'green', original_rating: 'Blue flag' }, NOW).tone, 'unknown');
  assert.equal(stationSignal({ color: 'green', original_rating: 'Blue flag', observed_at: 'not a date' }, NOW).tone, 'unknown');
});

test('sensors never get a safety colour', () => {
  const inside = stationSignal({ color: 'green', original_rating: 'Within source ranges', observed_at: ago(1), notes: 'Sensor conditions only; not a recreation assessment.' }, NOW);
  const outside = stationSignal({ color: 'red', original_rating: 'Outside source range', observed_at: ago(1), notes: 'Sensor conditions only; not a recreation assessment.' }, NOW);
  assert.equal(inside.tone, 'context');
  assert.equal(outside.tone, 'unusual');
  assert.equal(stationSignal({ color: 'green', original_rating: 'Within source ranges', observed_at: ago(7) }, NOW).tone, 'unknown');
});

test('a fresh sensor is not labelled old because the source rating says so', () => {
  const s = stationSignal({ color: 'blue', original_rating: 'Older / unavailable', observed_at: ago(1) }, NOW);
  assert.equal(s.tone, 'context');
  assert.doesNotMatch(s.label, /older/i);
});

test('measurement tones follow the source class and freshness', () => {
  assert.equal(measurementTone({ dashboard_class: 'good', observed_utc: ago(1) }, NOW), 'context');
  assert.equal(measurementTone({ dashboard_class: 'fail', observed_utc: ago(1) }, NOW), 'unusual');
  assert.equal(measurementTone({ dashboard_class: 'good', observed_utc: ago(30) }, NOW), 'unknown');
});

test('lab samples older than a week read as history', () => {
  assert.equal(labTone({ date: '2026-11-01' }, NOW), 'context');
  assert.equal(labTone({ date: '2026-09-01' }, NOW), 'historic');
  assert.equal(labTone({}, NOW), 'unknown');
});

test('missing rain hours are not counted as dry', () => {
  const hours = { time: [ago(3), ago(2), ago(1)], precipitation: [0.1, null, 0.2] };
  const w = rainWindow(hours, NOW - 4 * HOUR, NOW);
  assert.ok(Math.abs(w.total - 0.3) < 1e-9);
  assert.equal(w.known, 2);
  assert.equal(w.complete, false);
  assert.equal(rainWindow({ time: [], precipitation: [] }, 0, NOW).expected, 0);
});

test('days are sorted into past, today and forecast', () => {
  const time = [];
  const precipitation = [];
  for (let d = 0; d < 3; d++) for (let h = 0; h < 24; h++) { time.push(new Date(Date.UTC(2026, 10, 2 + d, h)).toISOString()); precipitation.push(0.01); }
  const days = rainByDay({ time, precipitation }, NOW);
  assert.deepEqual(days.map((x) => x.kind), ['observed', 'today', 'forecast']);
  assert.ok(Math.abs(days[0].total - 0.24) < 1e-9);
});

test('regatta phase comes from dates and the calendar status', () => {
  const e = { start_date: '2026-11-07', end_date: '2026-11-08', status: 'scheduled' };
  assert.equal(regattaPhase(e, '2026-11-03'), 'upcoming');
  assert.equal(regattaPhase(e, '2026-11-08'), 'now');
  assert.equal(regattaPhase(e, '2026-11-09'), 'past');
  assert.equal(regattaPhase({ ...e, status: 'cancelled' }, '2026-11-03'), 'cancelled');
});

test('date ranges and countdowns', () => {
  assert.equal(fmtDateRange('2026-11-07', '2026-11-08'), 'Nov 7–8, 2026');
  assert.equal(fmtDateRange('2026-10-31', '2026-11-01'), 'Oct 31 – Nov 1, 2026');
  assert.equal(fmtDateRange('2026-11-07', '2026-11-07'), 'Nov 7, 2026');
  assert.equal(daysUntil('2027-05-14', '2026-11-03'), 192);
});

test('calendar file ends the day after the last race day and escapes text', () => {
  const ics = icsFor({ id: 'x-2027', name: 'Row, Row; Row', start_date: '2027-05-14', end_date: '2027-05-15' }, { name: 'Schuylkill', city: 'Philadelphia', state: 'PA' }, new Date(NOW));
  assert.match(ics, /DTSTART;VALUE=DATE:20270514/);
  assert.match(ics, /DTEND;VALUE=DATE:20270516/);
  assert.ok(ics.includes(String.raw`SUMMARY:Row\, Row\; Row`));
});

test('flood status and escaping helpers', () => {
  assert.equal(normalizeFlood('Moderate'), 'moderate');
  assert.equal(normalizeFlood('no_flooding'), 'no_flooding');
  assert.equal(normalizeFlood('obs_not_current'), 'unknown');
  assert.equal(esc('<b>"x"</b>'), '&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('https://hocr.org/'), 'https://hocr.org/');
});


test('a plain calendar day is shown as that day, never the evening before', () => {
  // Cambridge's overflow reports give only a date. Read as midnight UTC it showed as "Nov 25, 7:00 PM" in Boston.
  assert.equal(fmtWhen('2026-11-26'), 'Nov 26');
  assert.equal(fmtWhen('2026-07-01'), 'Jul 1');
  assert.equal(fmtWhen('2026-02-30'), 'time not reported');
  assert.match(fmtWhen('2026-11-27T04:42:00.000Z'), /^Nov \d{1,2}, \d{1,2}:\d{2} [AP]M$/);
  assert.equal(fmtWhen(''), 'time not reported');
});
