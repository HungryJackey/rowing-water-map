// Water tests that clubs report themselves. Clubs fill in a Google Form; answers land in a Google Sheet that only
// R4HW can open; R4HW ticks "Approved" on the ones to post; a "Public" tab lists the approved rows without any
// contact details and is published as CSV. Each run of the job reads that CSV and stores what club pages show.
// Setup for R4HW: docs/club-reports.md.
//
//   CLUB_REPORTS_CSV   the Public tab's "Publish to web" CSV link
//   CLUB_REPORT_FORM   the form's pre-filled link, made with CLUBID and CLUBNAME typed into the two club questions
//
// Either can be set without the other: with only the form, club pages show the "Report a water test" button and
// no reports yet. With neither, the map shows nothing about club reports.

export const REPORT_COLUMNS = ['club_id', 'club_name', 'sampled_on', 'place', 'test', 'result', 'unit', 'method', 'lab_or_kit'];
const REQUIRED = ['club_id', 'sampled_on', 'test', 'result'];
const MAX_BYTES = 2_000_000;
export const KEEP_DAYS = 730;
export const PER_CLUB = 5;
// A published tab must never carry who reported a result. These stop the run instead of posting it.
const PRIVATE_HEADER = /e-?mail|phone|contact|your name|reporter/i;
const EMAIL = /[^\s@,;<>"]+@[^\s@,;<>"]+\.[a-z]{2,}/i;

export function parseCsv(text) {
  const src = String(text).replace(/^﻿/, '');
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// Google Sheets writes form dates in the sheet's locale (US: 11/20/2026); a formatted column may be 2026-11-20,
// and a formula column left unformatted gives the day number Sheets counts from 30 Dec 1899 (46346).
export function parseDay(raw) {
  const s = clean(raw, 40).split(' ')[0];
  if (/^\d{5}$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Number(s) * 864e5).toISOString().slice(0, 10);
  let y; let m; let d;
  let hit = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (hit) [, y, m, d] = hit.map(Number);
  else if ((hit = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) [, m, d, y] = hit.map(Number);
  else return null;
  const t = Date.UTC(y, m - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  return back.toISOString().slice(0, 10);
}

// The pre-filled link from Google Forms, with the placeholders the app swaps for each club.
export function checkFormLink(raw) {
  const s = clean(raw, 2000);
  if (!s) return { form: null };
  let u;
  try { u = new URL(s); } catch { return { form: null, problem: 'CLUB_REPORT_FORM is not a web address.' }; }
  if (u.protocol !== 'https:' || u.hostname !== 'docs.google.com' || !u.pathname.startsWith('/forms/')) return { form: null, problem: 'CLUB_REPORT_FORM must be a docs.google.com/forms link.' };
  if (!s.includes('CLUBID')) return { form: null, problem: 'CLUB_REPORT_FORM has no CLUBID in it. Make the pre-filled link with CLUBID typed into the Club ID question.' };
  return { form: s };
}

export function readReports(text, clubIds, now = Date.now()) {
  const rows = parseCsv(text);
  if (!rows.length) return { clubs: {}, counts: { rows: 0, shown: 0, unmatched: 0, skipped: 0, old: 0 } };
  const header = rows[0].map((h) => clean(h, 80).toLowerCase());
  const leaked = header.find((h) => PRIVATE_HEADER.test(h));
  if (leaked) throw new Error(`The published tab has a "${leaked}" column. Publish only the Public tab, which has no contact details.`);
  const missing = REQUIRED.filter((c) => !header.includes(c));
  if (missing.length) throw new Error(`The published tab is missing ${missing.join(', ')}. Its first row must be: ${REPORT_COLUMNS.join(', ')}.`);
  rows.slice(1).forEach((r, i) => {
    if (r.some((c) => EMAIL.test(c))) throw new Error(`Row ${i + 2} of the published tab contains an email address. Publish only the Public tab.`);
  });
  const col = Object.fromEntries(REPORT_COLUMNS.map((c) => [c, header.indexOf(c)]));
  const get = (r, c, max) => (col[c] < 0 ? '' : clean(r[col[c]], max));
  const tomorrow = new Date(now + 864e5).toISOString().slice(0, 10);
  const oldest = new Date(now - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
  const byClub = new Map();
  const counts = { rows: rows.length - 1, shown: 0, unmatched: 0, skipped: 0, old: 0 };
  for (const r of rows.slice(1)) {
    const clubId = get(r, 'club_id', 80);
    if (!clubIds.has(clubId)) { counts.unmatched++; continue; }
    const sampledOn = parseDay(get(r, 'sampled_on', 40));
    const test = get(r, 'test', 60); const result = get(r, 'result', 40);
    // Rows without a result are clubs asking about starting to test; they are never posted.
    if (!sampledOn || sampledOn > tomorrow || !test || !result) { counts.skipped++; continue; }
    if (sampledOn < oldest) { counts.old++; continue; }
    const row = { sampledOn, test, result, unit: get(r, 'unit', 30), method: get(r, 'method', 40), labOrKit: get(r, 'lab_or_kit', 80), place: get(r, 'place', 120) };
    if (!byClub.has(clubId)) byClub.set(clubId, []);
    byClub.get(clubId).push(row);
  }
  const clubs = {};
  for (const [id, list] of byClub) {
    clubs[id] = list.sort((a, b) => b.sampledOn.localeCompare(a.sampledOn)).slice(0, PER_CLUB);
    counts.shown += clubs[id].length;
  }
  return { clubs, counts };
}

export async function clubReports({ csvUrl, formLink, clubIds, fetcher = fetch, now = Date.now() }) {
  const { form, problem } = checkFormLink(formLink);
  const out = { checkedAt: new Date(now).toISOString(), form, sheet: false, clubs: {}, counts: { rows: 0, shown: 0, unmatched: 0, skipped: 0, old: 0 }, problems: problem ? [problem] : [] };
  const url = clean(csvUrl, 2000);
  if (!url) return out;
  if (!/^https:\/\//.test(url)) throw new Error('CLUB_REPORTS_CSV must start with https://');
  const r = await fetcher(url, { headers: { Accept: 'text/csv, text/plain' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`The published sheet answered ${r.status}`);
  const text = await r.text();
  if (text.length > MAX_BYTES) throw new Error('The published sheet is larger than 2 MB');
  if (/^\s*</.test(text)) throw new Error('The published sheet link returned a web page, not CSV. Choose "Comma-separated values (.csv)" when publishing.');
  const { clubs, counts } = readReports(text, clubIds, now);
  return { ...out, sheet: true, clubs, counts };
}
