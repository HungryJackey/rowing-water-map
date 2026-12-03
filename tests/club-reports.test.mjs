// Club water-test reports: the job reads R4HW's published Public tab, keeps only approved rows for known clubs,
// and refuses a tab that carries anyone's contact details.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_COLUMNS, checkFormLink, clubReports, parseCsv, parseDay, readReports } from '../backend/club-reports.mjs';
import { reportFormLink } from '../app/js/util.js';

const NOW = Date.parse('2026-11-27T18:00:00Z');
const CLUBS = new Set(['usrowing-94022', 'usrowing-170542']);
const header = REPORT_COLUMNS.join(',');
const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSexample/viewform?usp=pp_url&entry.111=CLUBID&entry.222=CLUBNAME';

test('CSV with quotes, commas and line breaks inside cells', () => {
  const rows = parseCsv('﻿a,b,c\r\n"x, y","he said ""hi""","line1\nline2"\n\n');
  assert.deepEqual(rows, [['a', 'b', 'c'], ['x, y', 'he said "hi"', 'line1\nline2']]);
});

test('sample dates in US and ISO form, and nothing else', () => {
  assert.equal(parseDay('11/20/2026'), '2026-11-20');
  assert.equal(parseDay('2026-11-20'), '2026-11-20');
  assert.equal(parseDay('11/20/2026 0:00:00'), '2026-11-20');
  assert.equal(parseDay('46346'), '2026-11-20');
  assert.equal(parseDay('2/30/2026'), null);
  assert.equal(parseDay('20 Nov 2026'), null);
  assert.equal(parseDay(''), null);
});

test('approved rows for known clubs, newest first, five per club', () => {
  const lines = [header];
  for (let d = 1; d <= 7; d++) lines.push(`usrowing-94022,Pocock Rowing Club,11/${d}/2026,End of dock,E. coli,${d * 10},MPN/100 mL,Certified lab,King County lab`);
  lines.push('usrowing-170542,Other,2026-11-25,,Enterococcus,<10,MPN/100 mL,Field test kit,');
  lines.push('not-a-club,Nobody,11/20/2026,,E. coli,5,MPN/100 mL,,');
  lines.push('usrowing-170542,Other,11/20/2026,,,,,,'); // a club asking about starting to test: no result
  lines.push('usrowing-170542,Other,12/25/2026,,E. coli,5,,,'); // in the future
  lines.push('usrowing-170542,Other,1/5/2024,,E. coli,5,,,'); // older than two years
  const { clubs, counts } = readReports(lines.join('\n'), CLUBS, NOW);
  assert.equal(clubs['usrowing-94022'].length, 5);
  assert.deepEqual(clubs['usrowing-94022'].map((r) => r.sampledOn), ['2026-11-07', '2026-11-06', '2026-11-05', '2026-11-04', '2026-11-03']);
  assert.deepEqual(clubs['usrowing-94022'][0], { sampledOn: '2026-11-07', test: 'E. coli', result: '70', unit: 'MPN/100 mL', method: 'Certified lab', labOrKit: 'King County lab', place: 'End of dock' });
  assert.equal(clubs['usrowing-170542'][0].result, '<10');
  assert.equal(clubs['not-a-club'], undefined);
  assert.deepEqual(counts, { rows: 12, shown: 6, unmatched: 1, skipped: 2, old: 1 });
});

test('a tab with contact details is refused, not posted', () => {
  assert.throws(() => readReports(`${header},your email\nusrowing-94022,P,11/20/2026,,E. coli,5,,,,a@b.org`, CLUBS, NOW), /Publish only the Public tab/);
  assert.throws(() => readReports(`${header}\nusrowing-94022,P,11/20/2026,,E. coli,5,,,ask jo@club.org`, CLUBS, NOW), /email address/);
  assert.throws(() => readReports('Timestamp,Club ID\n1,2', CLUBS, NOW), /missing club_id, sampled_on, test, result/);
});

test('cells are trimmed, cut to length and stripped of control characters', () => {
  const { clubs } = readReports(`${header}\nusrowing-94022,P,11/20/2026,"  dock\u0007  ",E. coli,${'9'.repeat(80)},,,`, CLUBS, NOW);
  assert.equal(clubs['usrowing-94022'][0].place, 'dock');
  assert.equal(clubs['usrowing-94022'][0].result.length, 40);
});

test('only a Google Forms pre-filled link with CLUBID is kept', () => {
  assert.equal(checkFormLink(FORM).form, FORM);
  assert.equal(checkFormLink('').form, null);
  assert.match(checkFormLink('https://forms.gle/abc').problem, /docs.google.com\/forms/);
  assert.match(checkFormLink('https://evil.example/forms/x?CLUBID').problem, /docs.google.com\/forms/);
  assert.match(checkFormLink('https://docs.google.com/forms/d/e/x/viewform').problem, /no CLUBID/);
  assert.match(checkFormLink('javascript:alert(1)').problem, /docs.google.com\/forms/);
});

test('the app pre-fills the form for one club', () => {
  assert.equal(reportFormLink(FORM, { id: 'usrowing-94022', name: 'Pocock Rowing Club' }),
    'https://docs.google.com/forms/d/e/1FAIpQLSexample/viewform?usp=pp_url&entry.111=usrowing-94022&entry.222=Pocock%20Rowing%20Club');
  assert.equal(reportFormLink(null, { id: 'x' }), null);
  assert.equal(reportFormLink('https://evil.example/?CLUBID', { id: 'x' }), null);
});

test('the job step: not set up, form only, and form plus sheet', async () => {
  const none = await clubReports({ clubIds: CLUBS, now: NOW });
  assert.deepEqual([none.form, none.sheet, Object.keys(none.clubs).length], [null, false, 0]);

  const formOnly = await clubReports({ formLink: FORM, clubIds: CLUBS, now: NOW });
  assert.deepEqual([formOnly.form, formOnly.sheet], [FORM, false]);

  const asked = [];
  const fetcher = async (url) => { asked.push(url); return new Response(`${header}\nusrowing-94022,P,11/20/2026,,E. coli,126,MPN/100 mL,Certified lab,`); };
  const both = await clubReports({ csvUrl: 'https://docs.google.com/spreadsheets/d/e/x/pub?gid=1&single=true&output=csv', formLink: FORM, clubIds: CLUBS, fetcher, now: NOW });
  assert.equal(asked.length, 1);
  assert.equal(both.sheet, true);
  assert.equal(both.clubs['usrowing-94022'][0].result, '126');

  await assert.rejects(clubReports({ csvUrl: 'http://insecure.example/x.csv', clubIds: CLUBS, fetcher, now: NOW }), /https/);
  await assert.rejects(clubReports({ csvUrl: 'https://x.example/a', clubIds: CLUBS, fetcher: async () => new Response('<html>sign in</html>'), now: NOW }), /web page, not CSV/);
  await assert.rejects(clubReports({ csvUrl: 'https://x.example/a', clubIds: CLUBS, fetcher: async () => new Response('', { status: 404 }), now: NOW }), /404/);
});
