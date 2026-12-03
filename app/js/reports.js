// Water tests a club reported through R4HW's form, shown after R4HW approved them (backend/club-reports.mjs).
// A club's own test is never an agency flag and never sets a pin's colour. Until R4HW's form is set up, the
// section stays hidden.
import { clubReports } from './data.js';
import { localTests } from './account.js';
import { daysUntil, esc, reportFormLink } from './util.js';

const ico = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const fmtDay = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
function ago(iso) {
  const n = -daysUntil(iso);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
}

function reportRow(r) {
  const how = [r.method, r.labOrKit].filter(Boolean).join(', ');
  const sub = [`Sampled ${fmtDay(r.sampledOn)} (${ago(r.sampledOn)})`, r.place, how].filter(Boolean).join(' · ');
  return `<div class="signal"><span class="conn-kind kind-report" aria-hidden="true"></span><div>
    <div class="signal-name">${esc(r.test)}: ${esc(r.result)}${r.unit ? ` ${esc(r.unit)}` : ''}</div>
    <div class="signal-sub">${esc(sub)}.</div>${r.prototype ? '<span class="tag gold">Test entry, this browser only</span>' : ''}</div></div>`;
}

export const reportButton = (link, label = 'Report a water test') => `<a class="pill small" href="${esc(link)}" target="_blank" rel="noopener">${esc(label)} ${ico('out')}</a>`;

// `el` sits in a hidden .section; it is shown once there is a report or a form to offer.
export async function renderClubReports(el, club) {
  if (!el) return;
  let d;
  try { d = await clubReports(); } catch { d = {}; }
  // Tests approved in the accounts prototype (this browser only) sit with the real ones, newest first.
  const list = [...(d.clubs?.[club.id] || []), ...localTests(club.id)].sort((a, b) => b.sampledOn.localeCompare(a.sampledOn));
  const form = reportFormLink(d.form, club);
  if (!list.length && !form) return;
  const button = form ? `<div class="row mt">${reportButton(form)}</div>` : '';
  el.innerHTML = list.length
    ? `${list.map(reportRow).join('')}
      <p class="fine mt">Reported by ${esc(club.name)} and posted after review by Rowers for Healthy Watersheds. These are the club’s own tests, not agency readings, so they never change the pin’s color.</p>${button}`
    : `<p class="note">No water test from this club has been posted yet.</p>${button}
      <p class="fine mt">Opens a Google Form. Rowers for Healthy Watersheds reviews each report before it appears here. No results yet? The same form lets your club ask about starting to test.</p>`;
  const section = el.closest('.section');
  if (section) section.hidden = false;
}
