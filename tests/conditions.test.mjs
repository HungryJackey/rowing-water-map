// The conditions block: facts for the day, no rowing call. Pure functions, so no browser is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compass, describeDay, describeWeek, elsewhere, fmtHour, meanDirection } from '../app/js/conditions.js';

const H = 3600e3;
const OFFSET = -5 * H; // US Eastern standard time
const DAY0 = Date.UTC(2026, 10, 10, 5); // local midnight, 10 Nov
const local = (hour, dayIndex = 0) => DAY0 + dayIndex * 24 * H + hour * H;
const day = (dayIndex = 0) => ({ date: new Date(local(0, dayIndex) + OFFSET).toISOString().slice(0, 10), sunrise: local(6.5, dayIndex), sunset: local(17, dayIndex) });

function hours(dayIndex, overrides = {}) {
  const rows = [];
  for (let h = 0; h < 24; h++) rows.push({ t: local(h, dayIndex), wind: 5, gust: 9, dir: 315, code: 1, precip: 0, temp: 50, ...(overrides[h] || {}) });
  return rows;
}
const ctx = (extra = {}) => ({ now: local(5), offset: OFFSET, ...extra });

test('compass points and a speed-weighted mean direction', () => {
  assert.equal(compass(0), 'N');
  assert.equal(compass(315), 'NW');
  assert.equal(compass(359), 'N');
  assert.equal(compass(-45), 'NW');
  assert.equal(compass(NaN), null);
  assert.equal(compass(meanDirection([{ dir: 350, wind: 10 }, { dir: 10, wind: 10 }])), 'N', 'averages across north, not to south');
  assert.equal(meanDirection([{ dir: 0, wind: 10 }, { dir: 180, wind: 10 }]), null, 'opposite winds cancel out');
  assert.equal(compass(meanDirection([{ dir: 90, wind: 1 }, { dir: 270, wind: 20 }])), 'W', 'the stronger wind counts more');
});

test('a day reports wind range, direction, gust, rain and temperature for daylight only', () => {
  const night = { 2: { wind: 40, gust: 60 } }; // outside daylight, must not count
  const d = describeDay(day(), hours(0, { ...night, 10: { wind: 12, gust: 21 }, 13: { precip: 0.2 } }), ctx());
  assert.equal(d.state, 'ok');
  assert.equal(d.facts.windMin, 5);
  assert.equal(d.facts.windMax, 12);
  assert.equal(d.facts.gustMax, 21);
  assert.equal(d.facts.dir, 'NW');
  assert.ok(Math.abs(d.facts.rain - 0.2) < 1e-9);
  assert.equal(d.facts.tempMax, 50);
});

test('there is no level, verdict or best time anywhere in the result', () => {
  const storm = Object.fromEntries([14, 15].map((h) => [h, { code: 95, wind: 25, gust: 40 }]));
  const d = describeDay(day(), hours(0, storm), ctx());
  for (const key of ['level', 'best', 'verdict', 'reasons']) assert.equal(d[key], undefined, key);
  assert.deepEqual(d.notes.map((n) => n.key), ['thunder']);
  assert.match(d.notes[0].text, /^Thunderstorms in the forecast, 2 PM–4 PM\.$/);
  assert.doesNotMatch(JSON.stringify(d), /stay off|not recommended|caution|safe|good/i);
});

test('NWS alerts that overlap daylight are listed once, in their own words', () => {
  const alerts = [
    { event: 'Small Craft Advisory', onset: new Date(local(12)).toISOString(), ends: new Date(local(20)).toISOString() },
    { event: 'Small Craft Advisory', onset: new Date(local(12)).toISOString(), ends: new Date(local(20)).toISOString() },
    { event: 'Frost Advisory', onset: new Date(local(1)).toISOString(), ends: new Date(local(4)).toISOString() },
  ];
  const d = describeDay(day(), hours(0), ctx({ alerts }));
  assert.deepEqual(d.alerts.map((a) => a.event), ['Small Craft Advisory']);
});

test('after sunset today reads as over; missing sun times or wind read as unknown, never as calm', () => {
  assert.equal(describeDay(day(), hours(0), ctx({ now: local(18), isToday: true })).state, 'over');
  assert.equal(describeDay({ ...day(), sunrise: NaN }, hours(0), ctx()).state, 'unknown');
  const blank = hours(0).map((h) => ({ ...h, wind: null, gust: null }));
  const d = describeDay(day(), blank, ctx());
  assert.equal(d.state, 'unknown');
  assert.equal(d.facts, null);
});

test('today starts at the current hour; the week starts today at the place', () => {
  const d = describeDay(day(), hours(0, { 8: { wind: 30, gust: 35 } }), ctx({ now: local(11.5), isToday: true }));
  assert.equal(d.facts.windMax, 5, 'the morning has passed');
  assert.equal(fmtHour(d.facts.from, OFFSET), '11 AM');
  const fc = { offset: OFFSET, daily: [0, 1, 2].map(day), hourly: [0, 1, 2].flatMap((i) => hours(i)) };
  const week = describeWeek(fc, { now: local(9) });
  assert.equal(week.length, 3);
  assert.ok(week[0].isToday && !week[1].isToday);
});

test('links out open the same spot in Windy and the NWS forecast', () => {
  const [windy, nws, lightning] = elsewhere(42.3601, -71.1234);
  assert.equal(windy.url, 'https://www.windy.com/?42.360,-71.123,12');
  assert.equal(nws.url, 'https://forecast.weather.gov/MapClick.php?lat=42.3601&lon=-71.1234');
  assert.match(lightning.url, /^https:\/\/www\.lightningmaps\.org\//);
});

test('no rowing-call wording is left in the app code', () => {
  const src = ['detail.js', 'main.js', 'conditions.js', 'pravaek.js', 'map.js'].map((f) => fs.readFileSync(new URL(`../app/js/${f}`, import.meta.url), 'utf8')).join('\n');
  for (const phrase of ['Good conditions', 'Row with caution', 'Not recommended', 'Best time', 'Good days this week', 'VERDICT']) {
    assert.ok(!src.includes(phrase), phrase);
  }
});
