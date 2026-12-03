// App start, routing, and the four tabs: Map, Regattas, Clubs, Guide.
// Conditions version of the merged map. Data comes from Pravaek V2 (see data.js and adapter.js). Changes from
// the client meeting: no rowing call anywhere, only agency flags keep a colour, water quality first, a one-time
// "what this is / isn't" card, contribution routes in the Guide, and an embed mode for rowersforwater.org.
import { FLOOD, LAYER_GROUPS, PARAMETERS, PRAVAEK_SITE, R4HW_JOIN, RAIN_STEPS, TONES } from './config.js';
import { clubReports, conditionsOn, loadEvidence, loadRegattasLive, loadShared, loadStatic, refreshColors, searchPlaces, sharedState, statusOf, store } from './data.js';
import { closeDetail, computeConditions, conditionsLine, eventRow, isSaved, prefs, refreshOpenClub, showClub, showGauge, showRegatta, showReport, showSpot, showStation, showVenue } from './detail.js';
import { fitUSA, focusOn, iconURL, initMap, map, refreshClubs, refreshEvidence, refreshRegattas, setLayer, setRainStep, state } from './map.js';
import { statusCounts, statusTag } from './pravaek.js';
import { reportButton } from './reports.js';
import { pinKey } from './adapter.js';
import { ACCOUNT_VIEWS, accountsOn, applyOverrides, cancelPick, hooks, renderAccountButton, showAccountView } from './account.js';
import { esc, fmtAge, fmtMiles, haversineKm, isoDay, regattaPhase, reportFormLink } from './util.js';

const $ = (id) => document.getElementById(id);
const ico = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const body = () => $('panel-body');
const phone = () => matchMedia('(max-width: 860px)').matches;

const ui = {
  tab: 'map',
  me: null,
  notes: {},
  errors: {},
  rainInfo: null,
  regatta: { when: 'upcoming', type: 'all', cat: 'all', state: 'all', limit: 40 },
  club: { q: '', kind: 'all', state: 'all', quality: 'all', status: 'all', limit: 40 },
  installEvent: null,
};

// ---- bottom sheet on phones
const SNAPS = { peek: 0.24, half: 0.55, full: 1 };
function setSnap(name) {
  $('panel').dataset.snap = name;
  const pct = `${Math.round(SNAPS[name] * 100)}%`;
  document.documentElement.style.setProperty('--sheet-h', pct);
  document.documentElement.style.setProperty('--sheet-px', pct);
}

function bindSheet() {
  const panel = $('panel');
  const handle = $('sheet-handle');
  let startY = 0; let startH = 0; let moved = false;
  handle.addEventListener('pointerdown', (e) => {
    if (!phone()) return;
    startY = e.clientY; startH = panel.offsetHeight; moved = false;
    handle.setPointerCapture(e.pointerId);
    panel.classList.add('dragging');
  });
  handle.addEventListener('pointermove', (e) => {
    if (!panel.classList.contains('dragging')) return;
    const dy = startY - e.clientY;
    if (Math.abs(dy) > 4) moved = true;
    const stage = panel.parentElement.offsetHeight;
    const h = Math.min(stage, Math.max(stage * SNAPS.peek * 0.7, startH + dy));
    document.documentElement.style.setProperty('--sheet-h', `${h}px`);
  });
  const end = () => {
    if (!panel.classList.contains('dragging')) return;
    panel.classList.remove('dragging');
    const stage = panel.parentElement.offsetHeight;
    if (!moved) {
      setSnap(panel.dataset.snap === 'peek' ? 'half' : panel.dataset.snap === 'half' ? 'full' : 'peek');
      return;
    }
    const ratio = panel.offsetHeight / stage;
    const best = Object.entries(SNAPS).sort((a, b) => Math.abs(a[1] - ratio) - Math.abs(b[1] - ratio))[0][0];
    setSnap(best);
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
  handle.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') setSnap(panel.dataset.snap === 'peek' ? 'half' : 'full');
    if (e.key === 'ArrowDown') setSnap(panel.dataset.snap === 'full' ? 'half' : 'peek');
  });
}

// ---- notes shown over the map
function renderNotes() {
  const msgs = [...Object.values(ui.errors), ...Object.values(ui.notes)].filter(Boolean);
  const el = $('map-note');
  el.hidden = !msgs.length;
  el.textContent = msgs.join(' ');
}
state.onNote = (key, msg) => { ui.notes[key] = msg; renderNotes(); };
state.onLayerError = (key, msg) => { ui.errors[key] = msg; renderNotes(); };

const OSM = '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';

// One line on how fresh the Pravaek V2 water status is. Shown under the club legend.
function statusFreshness() {
  const st = sharedState();
  if (st === 'checking') return 'Checking for water-quality flags and readings…';
  if (st === 'unavailable') return 'The water-status service didn’t answer. Pins show locations only, and every club reads as no current data.';
  if (st === 'expired') return 'The last water status has expired, so it isn’t shown as current. Retrying.';
  const n = statusCounts();
  const flags = n.ok + n.caution + n.avoid;
  return `${flags} ${flags === 1 ? 'club has' : 'clubs have'} an agency flag and ${n.context} ${n.context === 1 ? 'has' : 'have'} public data nearby. Checked ${fmtAge(store.shared.generatedAt)}.`;
}

// ---- MAP tab
function legendFor(id) {
  if (id === 'clubs') {
    return `${['ok', 'caution', 'avoid', 'context'].map((t) => `<div class="legend-row"><img class="legend-ico" alt="" src="${iconURL.status(t)}">${esc(statusLabel(t))}</div>`).join('')}
      <div class="legend-row"><span class="dot" style="background:var(--blue)"></span>No current flag or reading · boathouse or verified launch</div>
      <div class="legend-row"><span class="dot" style="background:#fff;box-shadow:inset 0 0 0 2.500px var(--blue)"></span>No current flag or reading · directory pin, may be an office or campus</div>
      <p class="fine mt">${esc(statusFreshness())}</p>
      <p class="fine mt">A color always belongs to the agency that posted it, and the club page names the agency. No pin says whether it’s safe to row.</p>`;
  }
  if (id === 'regattas') {
    return `<div class="legend-row"><img class="legend-ico" alt="" src="${iconURL.diamond('#D1A94A')}">Racing within 30 days</div>
      <div class="legend-row"><img class="legend-ico" alt="" src="${iconURL.diamond('#0F4068')}">Later date published</div>
      <div class="legend-row"><img class="legend-ico" alt="" src="${iconURL.diamond('#AD8F72')}">2026 edition only, next date not published. Shows as you zoom in.</div>
      <div class="chips mt" role="group" aria-label="Which venues to show">
        <button class="chip" data-rw="all" aria-pressed="${state.regattaWindow === 'all'}">All venues</button>
        <button class="chip" data-rw="upcoming" aria-pressed="${state.regattaWindow === 'upcoming'}">Upcoming only</button>
      </div>`;
  }
  if (id === 'rain') {
    return `<p>Use the bar on the map to move from rain that already fell to the forecast.</p>
      <p class="fine mt">Observed: NOAA River Forecast Center estimates. Now: NEXRAD radar via Iowa Environmental Mesonet. Forecast: NOAA Weather Prediction Center. Tap the map for rain totals at one spot.</p>`;
  }
  if (id === 'alerts') return '<p>Colors follow the National Weather Service’s own map. Tap the map to read what is active at that spot.</p>';
  if (id === 'gauges') {
    return `${['action', 'minor', 'moderate', 'major', 'no_flooding', 'unknown'].map((k) => `<div class="legend-row"><span class="tri" style="border-bottom-color:${FLOOD[k].color}"></span>${esc(FLOOD[k].label)}</div>`).join('')}`;
  }
  if (id === 'evidence') {
    const live = store.evidenceLive ? 'Current copy, updated about every 30 minutes.' : 'Saved copy. Times show how old each reading is.';
    return `<div class="filter-label" style="margin-top:0">Show results for</div>
      <div class="chips" role="group" aria-label="Water parameter">${PARAMETERS.map((p) => `<button class="chip" data-param="${p.id}" aria-pressed="${state.parameter === p.id}">${esc(p.label)}</button>`).join('')}</div>
      <div class="mt">${['ok', 'caution', 'avoid', 'context', 'unusual', 'historic', 'unknown'].map((t) => `<div class="legend-row"><img class="legend-ico" alt="" src="${iconURL.drop(t)}">${esc(TONES[t].label)}</div>`).join('')}</div>
      <p class="fine mt">Signal types stay separate, and nothing is averaged. There is no “safe to row” score. ${live}</p>`;
  }
  if (id === 'impaired') return '<p>States report these waters to EPA as not meeting a water-quality standard. Tap the map for the listing. Zoom in to see them.</p>';
  if (id === 'outfalls') return '<p><span class="dot" style="background:var(--brown);margin-right:6px"></span>EPA permit records. A location on file does not mean an overflow is happening.</p>';
  if (id === 'blooms') return '<p><span class="dot" style="background:#3f7d4f;margin-right:6px"></span>State and federal bloom reports. They can be weeks old.</p>';
  if (id === 'wastewater') return `<p><img class="legend-ico" alt="" src="${iconURL.plant()}" style="vertical-align:middle;margin-right:6px">EPA wastewater plant locations. A plant does not mean an overflow or an upstream connection.</p>`;
  if (id === 'watersheds') return '<p>Each outlined area drains to the same river system. Tap the map to name the watershed at that spot.</p>';
  return '';
}

const statusLabel = (tone) => ({ ok: 'Green flag posted by a public agency', caution: 'Caution flag posted by a public agency', avoid: 'Red flag posted by a public agency', context: 'Public data nearby, no agency flag. Tap for the reading.' })[tone];

function layerDesc(l) {
  if (l.id === 'clubs') {
    const n = statusCounts();
    const k = n.ok + n.caution + n.avoid + n.context;
    return `${store.clubs.length.toLocaleString('en-US')} clubs and programs${sharedState() === 'current' ? `, ${k} with a flag or reading` : ''}`;
  }
  if (l.id === 'regattas') return `${store.regattas.length} events at ${store.venues.length} venues, 2026 onward`;
  return l.desc;
}

const SWATCH = {
  clubs: '<span class="dot" style="width:18px;height:18px;background:var(--blue)"></span>',
  rain: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11Z" fill="#14c8fa" stroke="#1B629D" stroke-width="2"/></svg>',
  alerts: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 4 22 20H2Z" fill="#e0a21a" stroke="#514941" stroke-width="2" stroke-linejoin="round"/></svg>',
  gauges: '<span class="tri" style="border-bottom-color:#00cc00"></span>',
  impaired: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M3 8c3-3 6-3 9 0s6 3 9 0M3 16c3-3 6-3 9 0s6 3 9 0" fill="none" stroke="#b3261e" stroke-width="3" stroke-linecap="round"/></svg>',
  outfalls: '<span class="dot" style="width:14px;height:14px;background:var(--brown)"></span>',
  blooms: '<span class="dot" style="width:16px;height:16px;background:#3f7d4f"></span>',
  wastewater: '<svg viewBox="0 0 24 24" width="24" height="24"><rect x="4" y="4" width="16" height="16" rx="3.500" fill="#0F4068" stroke="#fff" stroke-width="2"/></svg>',
  watersheds: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M4 7 11 3l9 5-2 11-9 2-6-6Z" fill="#E9DED3" stroke="#0F4068" stroke-width="2" stroke-linejoin="round"/></svg>',
};

function renderMapTab() {
  body().innerHTML = `
    <h1>Find your water</h1>
    ${welcomeCard()}
    ${savedStrip()}
    ${LAYER_GROUPS.map((g) => `<div class="group-title">${esc(g.title)}</div>${g.layers.map((l) => `
      <div class="layer">
        <div class="layer-row">
          <span class="layer-swatch">${l.id === 'regattas' ? `<img src="${iconURL.diamond('#0F4068')}" width="24" height="24" alt="">` : l.id === 'evidence' ? `<img src="${iconURL.drop('context')}" width="24" height="28" alt="">` : SWATCH[l.id]}</span>
          <span class="layer-text"><div class="layer-name" id="ln-${l.id}">${esc(l.name)}</div><div class="layer-desc">${esc(layerDesc(l))}</div></span>
          <button class="switch" type="button" role="switch" aria-labelledby="ln-${l.id}" aria-checked="${state.on[l.id]}" data-layer="${l.id}"></button>
        </div>
        ${state.on[l.id] ? `<div class="layer-more">${legendFor(l.id)}</div>` : ''}
      </div>`).join('')}`).join('')}
    ${footerBand()}`;
  bindWelcome();
  fillSavedConditions();
  body().querySelectorAll('[data-layer]').forEach((b) => b.addEventListener('click', () => toggleLayer(b.dataset.layer)));
  body().querySelectorAll('[data-param]').forEach((b) => b.addEventListener('click', () => {
    state.parameter = b.dataset.param;
    refreshEvidence();
    renderMapTab();
  }));
  body().querySelectorAll('[data-rw]').forEach((b) => b.addEventListener('click', () => {
    state.regattaWindow = b.dataset.rw;
    refreshRegattas();
    renderMapTab();
  }));
}

function footerBand() {
  return `<div class="footer-band"><h2>Rowers for Healthy Watersheds</h2>
    <p class="small" style="margin-top:8px">Capstone prototype. Figures are shown as public sources publish them. We don’t check conditions at your launch.</p>
    <p class="small" style="margin-top:6px">Contact: <a href="mailto:lauren@rowersforwater.org">lauren@rowersforwater.org</a></p></div>`;
}

// First visit only: what the map is and isn't, in two lines. Remembered on this device.
function welcomeCard() {
  if (prefs.read('r4hw.welcomed', false)) return '';
  return `<div class="band welcome" id="welcome">
    <p><b>What this is.</b> Public water-quality and weather data for U.S. rowing clubs and regattas. Every figure names its source and when it was checked.</p>
    <p class="mt"><b>What it isn’t.</b> A safety rating, or a call on whether to row. That stays with your club and your coach.</p>
    <div class="row mt"><button class="pill small" type="button" id="welcome-ok">Got it</button><a class="pill ghost small" href="${R4HW_JOIN}" target="_blank" rel="noopener">New here? Get involved ${ico('out')}</a></div></div>`;
}

function bindWelcome() {
  $('welcome-ok')?.addEventListener('click', () => { prefs.write('r4hw.welcomed', true); $('welcome')?.remove(); });
}

// Saved clubs show today's wind and rain on the list. Facts only: no colour, no call.
async function fillSavedConditions() {
  for (const el of document.querySelectorAll('[data-cond]')) {
    const c = store.clubById.get(el.dataset.cond);
    if (!c) continue;
    const o = await computeConditions(c.lat, c.lng).catch(() => null);
    el.textContent = conditionsLine(o);
  }
}

function savedStrip() {
  const ids = prefs.read('r4hw.saved', []).filter((id) => store.clubById.has(id));
  if (!ids.length) return '';
  return `<div class="group-title">My club</div>${ids.map((id) => {
    const c = store.clubById.get(id);
    return `<a class="card-btn" href="#/club/${encodeURIComponent(id)}"><span class="layer-swatch" style="color:var(--gold)">${ico('star-on')}</span><span class="card-main"><span class="card-title">${esc(c.name)}</span><div class="card-sub">${esc(c.watershed ? `${c.watershed} watershed` : c.state || '')}</div>${conditionsOn() ? `<span class="mini-cond" data-cond="${esc(id)}">Loading today’s forecast…</span>` : ''}${statusTag(id)}</span></a>`;
  }).join('')}`;
}

async function toggleLayer(id) {
  const on = !state.on[id];
  const res = setLayer(id, on);
  ui.errors[id] = null;
  if (id === 'rain') {
    renderRainBar();
    ui.rainInfo = await res;
    renderRainBar();
  }
  if (id === 'evidence') { await store.evidenceReady; refreshEvidence(); }
  renderMapTab();
  renderNotes();
}

// ---- rain bar over the map
function renderRainBar() {
  const el = $('rainbar');
  el.hidden = !state.on.rain;
  if (!state.on.rain) return;
  const step = RAIN_STEPS.find((s) => s.id === state.rainStep);
  const legend = store.legend.filter((l) => /to|≥/.test(l.label));
  const button = (s) => `<button class="rain-step ${s.kind === 'now' ? 'is-now' : ''}" type="button" data-step="${s.id}" aria-pressed="${s.id === step.id}" title="${esc(s.title)}">${esc(s.short)}</button>`;
  let caption = step.title;
  if (step.kind === 'forecast' && ui.rainInfo?.valid) caption += `. Valid ${ui.rainInfo.valid}.`;
  if (step.kind === 'forecast' && ui.rainInfo?.areas === 0) caption += ' No measurable rain forecast.';
  const ramp = step.id === 'radar'
    ? '<p class="fine" style="margin-top:6px">Radar shows where rain is falling now, not how much has fallen.</p>'
    : `<div class="rain-legend" role="img" aria-label="Rain in inches, from under 0.1 to over 10">${legend.map((l) => `<i style="background:${l.color}" title="${esc(l.label)} in"></i>`).join('')}</div>
       <div class="rain-ticks"><span>0.01</span><span>0.5</span><span>1</span><span>2</span><span>4</span><span>10+ in</span></div>`;
  el.innerHTML = `
    <div class="rain-head"><span>← Already fell</span><span>Forecast →</span></div>
    <div class="rain-steps" role="group" aria-label="Rainfall time">
      ${RAIN_STEPS.filter((s) => s.kind === 'observed').map(button).join('')}<span class="rain-sep"></span>
      ${RAIN_STEPS.filter((s) => s.kind === 'now').map(button).join('')}<span class="rain-sep"></span>
      ${RAIN_STEPS.filter((s) => s.kind === 'forecast').map(button).join('')}
    </div>${ramp}
    <div class="rain-caption">${esc(caption)}</div>`;
  el.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', async () => {
    state.rainStep = b.dataset.step;
    ui.rainInfo = null;
    renderRainBar();
    ui.rainInfo = await setRainStep(b.dataset.step);
    renderRainBar();
    renderNotes();
  }));
}

// ---- REGATTAS tab
const TYPE_FILTERS = [['all', 'All'], ['head_race', 'Head race'], ['sprint', 'Sprint'], ['coastal', 'Coastal'], ['championship', 'Championship']];
// Junior and high school are one group: in U.S. rowing, juniors are high-school-age crews, and 74 of the events
// tagged one are tagged the other as well. The raw tags stay in the CSV download.
const CAT_FILTERS = [['all', 'All'], ['Junior', 'Junior / high school'], ['Collegiate', 'Collegiate'], ['Masters', 'Masters'], ['Adaptive', 'Adaptive']];
const inCat = (e, cat) => (cat === 'Junior' ? e.categories.includes('Junior') || e.categories.includes('High school') : e.categories.includes(cat));
const WHEN_FILTERS = [['upcoming', 'Upcoming'], ['past', 'Past 2026'], ['all', 'All']];

function filteredRegattas() {
  const f = ui.regatta;
  const today = isoDay();
  let rows = store.regattas.filter((e) => {
    const phase = regattaPhase(e, today);
    if (f.when === 'upcoming' && !['upcoming', 'now'].includes(phase)) return false;
    if (f.when === 'past' && !['past', 'cancelled'].includes(phase)) return false;
    if (f.type === 'championship' && !e.championship) return false;
    if (!['all', 'championship'].includes(f.type) && e.event_type !== f.type) return false;
    if (f.cat !== 'all' && !inCat(e, f.cat)) return false;
    if (f.state !== 'all' && store.venueById.get(e.venue_id)?.state !== f.state) return false;
    return true;
  });
  rows = rows.sort((a, b) => (f.when === 'past' ? b.start_date.localeCompare(a.start_date) : a.start_date.localeCompare(b.start_date)));
  return rows;
}

function chipRow(name, list, current) {
  return `<div class="chips" role="group" aria-label="${esc(name)}">${list.map(([v, label]) => `<button class="chip" data-f="${esc(name)}" data-v="${esc(v)}" aria-pressed="${current === v}">${esc(label)}</button>`).join('')}</div>`;
}

function renderRegattasTab() {
  const f = ui.regatta;
  const rows = filteredRegattas();
  const states = [...new Set(store.venues.map((v) => v.state))].sort();
  let lastMonth = '';
  const list = rows.slice(0, f.limit).map((e) => {
    const month = new Date(`${e.start_date}T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const head = month !== lastMonth ? `<div class="month">${esc(month)}</div>` : '';
    lastMonth = month;
    return head + eventRow(e);
  }).join('');
  body().innerHTML = `
    <h1>Regattas</h1>
    <p class="lede">Dates, courses and the water each race uses.</p>
    <div class="filter-label">When</div>${chipRow('when', WHEN_FILTERS, f.when)}
    <div class="filter-label">Race type</div>${chipRow('type', TYPE_FILTERS, f.type)}
    <div class="filter-label">Crews</div>${chipRow('cat', CAT_FILTERS, f.cat)}
    <div class="filter-label"><label for="rg-state">State</label></div>
    <select id="rg-state" class="chip"><option value="all">All states</option>${states.map((s) => `<option ${f.state === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
    <p class="count-line" role="status">${rows.length} ${rows.length === 1 ? 'event' : 'events'}</p>
    ${list || '<p class="empty">No events match these filters.</p>'}
    ${rows.length > f.limit ? '<button class="pill ghost more-btn" id="more">Show more</button>' : ''}
    <p class="fine mt-l">Most spring 2027 dates are not published yet. Dates from USRowing’s schedule, the row2k calendar, event sites and organizer feeds${store.regattasLive ? '' : ' (saved copy)'}. Please confirm with the host before you travel.</p>
    <div class="row mt"><a class="pill ghost small" href="data/regattas.csv" download>${ico('download')} Download the data</a></div>
    <p class="fine mt">Venue coordinates in the download are ${OSM}, under the Open Database License (ODbL).</p>
    ${footerBand()}`;
  body().querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => {
    ui.regatta[b.dataset.f] = b.dataset.v;
    ui.regatta.limit = 40;
    renderRegattasTab();
  }));
  $('rg-state').addEventListener('change', (e) => { ui.regatta.state = e.target.value; ui.regatta.limit = 40; renderRegattasTab(); });
  $('more')?.addEventListener('click', () => { ui.regatta.limit += 60; renderRegattasTab(); });
}

// ---- CLUBS tab
// How many clubs have any public sample or sensor within about 5 miles. The gap is the point: most don't.
let coverage = null;
function coverageLine() {
  const ev = store.evidence;
  if (!ev) return '';
  if (coverage?.ev !== ev) {
    const pts = [...ev.stations.map((s) => [s.latitude, s.longitude]), ...(ev.labs || []).map((l) => [l.lat, l.lng])].filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));
    const n = store.clubs.filter((c) => pts.some(([a, b]) => Math.abs(a - c.lat) < 0.08 && haversineKm(c.lat, c.lng, a, b) <= 8)).length;
    coverage = { ev, n, total: store.clubs.length };
  }
  return `<div class="band-soft mt"><p><b>${coverage.n.toLocaleString('en-US')} of ${coverage.total.toLocaleString('en-US')} clubs</b> have a public water sample or sensor within 5 miles. <a href="#/guide/help">Help close the gap</a></p></div>`;
}
const KIND_FILTERS = [['all', 'All'], ['club', 'Club'], ['college', 'College'], ['junior', 'Junior / high school'], ['masters', 'Masters']];
const inKind = (c, kind) => (kind === 'junior' ? c.kind === 'junior' || c.kind === 'school' : c.kind === kind);
const QUALITY_FILTERS = [['all', 'All pins'], ['boathouse', 'Boathouse located']];
const STATUS_FILTERS = [['all', 'All'], ['current', 'Has a flag or reading']];

function filteredClubs() {
  const f = ui.club;
  const q = f.q.trim().toLowerCase();
  const rows = store.clubs.filter((c) => {
    if (f.kind !== 'all' && !inKind(c, f.kind)) return false;
    if (f.state !== 'all' && c.state !== f.state) return false;
    if (f.quality === 'boathouse' && c.location_quality === 'directory') return false;
    if (f.status === 'current' && statusOf(c.id).tone === 'unknown') return false;
    if (q && !c.name.toLowerCase().includes(q) && !(c.watershed || '').toLowerCase().includes(q) && !(c.water_body || '').toLowerCase().includes(q)) return false;
    return true;
  });
  if (ui.me) {
    return rows.map((c) => ({ c, km: haversineKm(ui.me.lat, ui.me.lng, c.lat, c.lng) })).sort((a, b) => a.km - b.km);
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ c }));
}

function clubRows() {
  const rows = filteredClubs();
  const list = rows.slice(0, ui.club.limit).map(({ c, km }) => `<a class="card-btn" href="#/club/${encodeURIComponent(c.id)}">
    <span class="card-main"><span class="card-title">${isSaved(c.id) ? '★ ' : ''}${esc(c.name)}</span>
    <div class="card-sub">${esc([c.state, c.watershed ? `${c.watershed} watershed` : null, km != null ? fmtMiles(km) : null].filter(Boolean).join(' · '))}</div>
    ${statusTag(c.id)}${c.location_quality !== 'directory' ? '<span class="tag navy">Boathouse located</span>' : ''}${c.tide ? '<span class="tag">Tides</span>' : ''}</span></a>`).join('');
  return `<p class="count-line" role="status">${rows.length.toLocaleString('en-US')} ${rows.length === 1 ? 'club' : 'clubs'}${ui.me ? ', nearest first' : ''}</p>
    ${list || `<p class="empty">${ui.club.status === 'current' && sharedState() !== 'current' ? esc(statusFreshness()) : 'No clubs match. Try fewer filters.'}</p>`}
    ${rows.length > ui.club.limit ? '<button class="pill ghost more-btn" id="more">Show more</button>' : ''}`;
}

function renderClubsTab() {
  const f = ui.club;
  const states = [...new Set(store.clubs.map((c) => c.state).filter(Boolean))].sort();
  body().innerHTML = `
    <h1>Clubs</h1>
    <p class="lede">Save your club to see its water quality and today’s conditions first.</p>
    ${coverageLine()}
    ${savedStrip()}
    <div class="row mt"><button class="pill small" id="near" type="button">${ico('locate')} Nearest to me</button></div>
    <div class="filter-label"><label for="club-q">Name or watershed</label></div>
    <div class="search" style="max-width:none"><input id="club-q" type="search" value="${esc(f.q)}" placeholder="Filter this list"></div>
    <div class="filter-label">Club level</div><p class="fine" style="margin:-4px 0 6px">Level assumed from the club name</p>${chipRow('kind', KIND_FILTERS, f.kind)}
    <div class="filter-label">Water quality</div>${chipRow('status', STATUS_FILTERS, f.status)}
    <div class="filter-label">Location</div>${chipRow('quality', QUALITY_FILTERS, f.quality)}
    <div class="filter-label"><label for="club-state">State</label></div>
    <select id="club-state" class="chip"><option value="all">All states</option>${states.map((s) => `<option ${f.state === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
    <div id="club-list">${clubRows()}</div>
    <p class="fine mt-l">The club locations were taken from USRowing’s Find a Club directory. The pin may not be an exact representation of the rowing location.</p>
    ${footerBand()}`;
  const bindMore = () => $('more')?.addEventListener('click', () => { ui.club.limit += 80; $('club-list').innerHTML = clubRows(); bindMore(); });
  bindMore();
  body().querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => {
    ui.club[b.dataset.f] = b.dataset.v;
    ui.club.limit = 40;
    renderClubsTab();
  }));
  $('club-state').addEventListener('change', (e) => { ui.club.state = e.target.value; ui.club.limit = 40; renderClubsTab(); });
  fillSavedConditions();
  $('club-q').addEventListener('input', (e) => { ui.club.q = e.target.value; ui.club.limit = 40; $('club-list').innerHTML = clubRows(); bindMore(); });
  $('near').addEventListener('click', () => locateMe(renderClubsTab));
}

// ---- GUIDE tab
function renderGuideTab() {
  const sc = store.scorecard;
  const m = store.meta;
  body().innerHTML = `
    <img class="hero-photo" alt="A single sculler seen from above on dark green water" src="icons/hero.jpg">
    <p class="fine" style="margin:-16px 0 16px">Photo: Unsplash, as used on rowersforwater.org</p>
    <span class="prototype">Capstone prototype</span>
    <h1>About this map</h1>
    <div class="section"><h3>What it is</h3><p>This map provides estimated locations of U.S. rowing clubs and regattas, alongside publicly available water quality data. Source information and the most recent known data collection period are included for each location.</p></div>
    <div class="section"><h3>What it isn’t</h3><p>The water quality data collection points may sit miles from your launch, and therefore, this map cannot act as a safety rating. Your club’s rules, your coach, and your own discretion should come first.</p></div>
    <div class="section"><h3>Colors on club pins</h3><p>A colored pin indicates that a public agency has posted water quality data at your location. A pin with a wave symbol indicates that publicly available water quality data has been identified near the club, but no safety color was assigned by the source. A plain dot indicates that no current water quality data has been found at your location. This means the water quality is unknown. It doesn’t mean the water is clean, or that it is unsafe.</p></div>
    <div class="section"><h3>Samples and sensors</h3><p>Sensors and lab samples near a club add context. They don’t measure the water at your dock, and old readings stay marked as old.</p></div>

    <div id="install-box"></div>

    <div class="section"><h2>Clean regatta scorecard</h2>
      <p class="mt">A team draft for regatta organizers: ${sc.areas.length} areas, three steps each. A tier describes what an event does. It isn’t a water-quality color.</p>
      <div class="mt">${sc.areas.map((a) => `<details class="tier"><summary>${esc(a.name)}</summary>${sc.tiers.map((t, i) => `<h3 style="margin-top:10px">${esc(t)}</h3><ul>${a.tiers[i].map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}</details>`).join('')}</div>
      <p class="fine mt">Draft ${esc(sc.version)}. Point weights and verification are still open.</p>
    </div>

    <div class="section"><h2>Your club</h2>
      ${accountsOn() ? '<p class="mt">Anyone can use this map without an account. Club members can register to send their club’s water tests and suggest a better pin, and R4HW staff sign in to review them. Accounts are a prototype for now and stay in your browser.</p>' : '<p class="mt">This map is open to everyone and never signs you in. Club checklists and the scorecard are for registered clubs.</p>'}
      <div class="row mt">${accountsOn() ? '<a class="pill small" href="#/sign-in">Sign in or register</a>' : ''}<a class="pill ${accountsOn() ? 'ghost ' : ''}small" href="${R4HW_JOIN}" target="_blank" rel="noopener">Get involved ${ico('out')}</a><a class="pill ghost small" href="${PRAVAEK_SITE}/sign-in" target="_blank" rel="noopener">Club scorecard sign-in ${ico('out')}</a></div>
    </div>

    <div class="section" id="sec-help"><h2>Help fill the gaps</h2>
      <p class="mt">Most of the club locations on this map have no publicly available water quality samples or sensors within 5 miles. Your club is encouraged to take ownership of its water quality. To learn more about how to conduct water testing at your site, click “Get involved.”</p>
      <div class="row mt"><a class="pill small" href="${R4HW_JOIN}" target="_blank" rel="noopener">Get involved ${ico('out')}</a></div>
      <div class="band-soft mt"><p><b>What happens to data you share</b></p>
        <p class="small mt">Scorecard answers stay between your club and Rowers for Healthy Watersheds. They don’t change anything on this public map. Water tests a club reports appear on that club’s page under the club’s name, after Rowers for Healthy Watersheds reviews them. The plan is for sensor and lab data from testing partners to appear the same way, under the partner’s name. A self-report is never shown as an agency flag.</p></div>
      <details class="tier mt"><summary>Report your club’s water test</summary>
        <p class="mt">If your club tests its water, or sends samples to a lab, send the result to Rowers for Healthy Watersheds. After review it appears on your club’s page.</p>
        <div class="row mt" id="guide-report"><a class="pill small" href="${esc(sensorMail())}">Email the result</a></div>
      </details>
      <details class="tier"><summary>Ask for testing where you row</summary>
        <p class="mt">Ask your representative or water agency for more regular testing. Edit this message, then copy it.</p>
        <label class="filter-label" for="action-message">Your message</label>
        <textarea id="action-message" class="action-message" rows="7">${esc(actionMessage())}</textarea>
        <div class="row mt"><button class="pill small" type="button" id="action-copy">Copy message</button><a class="pill ghost small" href="https://www.usa.gov/elected-officials" target="_blank" rel="noopener">Find your representatives ${ico('out')}</a></div>
        <p class="fine mt" id="action-copy-status" role="status"></p>
      </details>
      <details class="tier"><summary>Share your club’s weather station or water sensor</summary>
        <p class="mt">If your club runs a weather station or a water sensor, or sends samples to a lab, tell us what it measures, how often, and where the readings are posted.</p>
        <div class="row mt"><a class="pill small" href="${esc(sensorMail())}">Email the details</a></div>
      </details>
      <details class="tier"><summary>Got sick after rowing?</summary>
        <p class="mt">Write down the date, where you rowed, whether you went in or swallowed water, and when symptoms started. See a doctor if you need one, and tell your state or local health department. Health departments track illness from water contact.</p>
        <div class="row mt"><a class="pill ghost small" href="https://www.epa.gov/aboutepa/health-and-environmental-agencies-us-states-and-territories" target="_blank" rel="noopener">Find your state health department ${ico('out')}</a></div>
      </details>
      <details class="tier"><summary>Report a spill or pollution</summary>
        <p class="mt">Seen a spill, a sheen, dead fish or oddly colored water? Note the place and time, and take a photo from shore if it’s safe. Oil and chemical spills go to the National Response Center. Other suspected pollution goes to EPA.</p>
        <div class="row mt"><a class="pill ghost small" href="https://nrc.uscg.mil/" target="_blank" rel="noopener">National Response Center ${ico('out')}</a><a class="pill ghost small" href="https://echo.epa.gov/report-environmental-violations" target="_blank" rel="noopener">Report pollution to EPA ${ico('out')}</a></div>
      </details>
      <details class="tier"><summary>Find a lab to test your water</summary>
        <p class="mt">Ask a lab or a local river group for help. Look for a lab that tests river or coastal water for bacteria, and confirm the test, the cost and the sampling steps before you collect water.</p>
        <div class="row mt"><a class="pill ghost small" href="https://www.epa.gov/aboutepa/health-and-environmental-agencies-us-states-and-territories" target="_blank" rel="noopener">Your state’s environmental agency ${ico('out')}</a></div>
      </details>
    </div>

    <div class="section"><h2>Where the data comes from</h2>
      <div class="mt">
        <div class="src-row"><b>Clubs: ${store.clubs.length.toLocaleString('en-US')}</b>USRowing’s Find a Club directory, with boathouse and launch locations corrected for R4HW. ${sharedState() === 'current' ? 'Current copy.' : `Saved copy from ${esc(m.built)} until the current directory loads.`} Watershed and state added from USGS and Census outlines.</div>
        <div class="src-row"><b>Water status and connections</b>Official advisories (CRWA, Orange County Health Care Agency), public bacteria results (USGS BacteriaALERT, city and waterkeeper programs) and NOAA radar rain estimates, matched to clubs by the map’s rules about every 30 minutes; this page checks for a new copy every 10 minutes.</div>
        <div class="src-row"><b>Regattas: ${store.regattas.length} events at ${store.venues.length} venues</b>USRowing’s published schedule, the row2k calendar, event sites and organizer feeds. ${store.regattasLive ? 'Current copy.' : `Saved ${esc(m.regattas_built || m.built)}.`} Every record stays “needs review” until someone confirms it.</div>
        <div class="src-row"><b>Tides and air quality</b>NOAA tide predictions for clubs with a recorded station, and AirNow reporting-area air quality.</div>
        <div class="src-row"><b>Rain</b>NOAA River Forecast Centers (observed), NEXRAD via Iowa Environmental Mesonet (radar), NOAA Weather Prediction Center (forecast), Open-Meteo (point totals).</div>
        <div class="src-row"><b>Alerts and rivers</b>National Weather Service, NOAA National Water Prediction Service, USGS.</div>
        <div class="src-row"><b>Water evidence</b>CRWA, Reservoir Center, EPA, King County, DC Water, City of Portland, NYC Water Check and other public programs.</div>
        <div class="src-row"><b>Listings and boundaries</b>US EPA ATTAINS, ECHO and sewershed data, USGS Watershed Boundary Dataset, OpenStreetMap.</div>
      </div>
    </div>

    <div class="section"><h2>Credits and licenses</h2>
      <div class="mt">
        <div class="src-row"><b>Map data</b>${OSM}, under the Open Database License (ODbL). Map tiles from OpenFreeMap, with map design from OpenMapTiles. Venue and some club coordinates also come from OpenStreetMap.</div>
        <div class="src-row"><b>Weather at a point</b><a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>, under CC BY 4.0. Place search uses Open-Meteo, with location data from <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a> under a Creative Commons Attribution license.</div>
        <div class="src-row"><b>Government data</b>Data from NOAA, the National Weather Service, USGS, AirNow and US EPA is in the public domain. Radar images come from the Iowa Environmental Mesonet at Iowa State University.</div>
        <div class="src-row"><b>This version</b>Club matching and water rules from the earlier R4HW water map by Pravaek; interface and map style from the Outlook rowing-water map. The data itself comes from the sources above. Changed after the client meeting in November 2026: plain conditions in place of the rowing outlook, and color only for agency flags. A separate link: the earlier maps are unchanged.</div>
        <div class="src-row"><b>Software and fonts</b><a href="https://github.com/maplibre/maplibre-gl-js/blob/v5.6.2/LICENSE.txt" target="_blank" rel="noopener">MapLibre GL JS</a>, under the BSD 3-Clause license. Archivo Black and Space Grotesk fonts, under the SIL Open Font License.</div>
        <div class="src-row"><b>Logo and photo</b>The logo belongs to Rowers for Healthy Watersheds. Photo from Unsplash, as used on rowersforwater.org.</div>
      </div>
    </div>
    ${footerBand()}`;
  renderInstallBox();
  fillGuideReport();
  $('action-copy')?.addEventListener('click', async () => {
    const out = $('action-copy-status');
    try {
      await navigator.clipboard.writeText($('action-message').value);
      out.textContent = 'Copied. Paste it into an email or contact form.';
    } catch {
      $('action-message').select();
      out.textContent = 'Select the text and copy it by hand.';
    }
  });
}

// Once R4HW's report form is set up, the guide offers it in place of the email: pre-filled for the saved club,
// or pointing to club pages, where the form knows which club it is for.
async function fillGuideReport() {
  let d;
  try { d = await clubReports(); } catch { return; }
  const el = $('guide-report');
  if (!el || !d.form) return;
  const club = store.clubById.get(prefs.read('r4hw.saved', [])[0]);
  const link = club && reportFormLink(d.form, club);
  el.innerHTML = link ? reportButton(link, `Report a test for ${club.name}`) : '<p class="note">Open your club’s page on this map and choose Report a water test. The form then knows which club it’s for.</p>';
}

// A prefilled email for clubs with their own station or sensor. Opens the viewer's mail app; nothing is sent here.
function sensorMail() {
  const club = store.clubById.get(prefs.read('r4hw.saved', [])[0]);
  const lines = [`Club: ${club ? club.name : ''}`, '', 'What it measures (weather, water temperature, bacteria, other):', '', 'How often:', '', 'Where readings are posted (link, if public):', ''];
  return `mailto:lauren@rowersforwater.org?subject=${encodeURIComponent('Club data for the rowing water map')}&body=${encodeURIComponent(lines.join('\n'))}`;
}

// Pravaek V2's monitoring request, named for the saved club when there is one.
function actionMessage() {
  const club = store.clubById.get(prefs.read('r4hw.saved', [])[0]);
  return `Hello,\n\nI am asking for more regular water-quality monitoring ${club ? `near ${club.name}` : 'at [water body / rowing location]'}. People row here and need recent bacteria results and clear pollution alerts. Could you tell us what testing is already done, where results are shared, and how our community can help improve monitoring?\n\nThank you,\n[Your name]`;
}

const link = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;

function renderInstallBox() {
  const box = $('install-box');
  if (!box) return;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone) { box.innerHTML = ''; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  box.innerHTML = `<div class="band section"><h3>Put it on your phone</h3>
    ${ui.installEvent ? '<p class="mt" style="margin-top:6px">Install the app for one-tap access and offline use of clubs and regattas.</p><button class="pill small mt" id="install">Install the app</button>'
    : ios ? '<p style="margin-top:6px">In Safari, tap Share, then Add to Home Screen.</p>'
      : '<p style="margin-top:6px">In your browser menu, choose Install app or Add to Home Screen.</p>'}</div>`;
  $('install')?.addEventListener('click', async () => {
    ui.installEvent.prompt();
    await ui.installEvent.userChoice;
    ui.installEvent = null;
    renderInstallBox();
  });
}

// ---- search
let searchSerial = 0;
function bindSearch() {
  const input = $('search');
  const out = $('search-results');
  const close = () => { out.hidden = true; };
  const run = async () => {
    const q = input.value.trim().toLowerCase();
    if (q.length < 2) { close(); return; }
    const serial = ++searchSerial;
    const clubs = store.clubs.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 6);
    const today = isoDay();
    const events = store.regattas.filter((e) => e.name.toLowerCase().includes(q)).sort((a, b) => (regattaPhase(a, today) === 'past') - (regattaPhase(b, today) === 'past') || a.start_date.localeCompare(b.start_date)).slice(0, 5);
    const venues = store.venues.filter((v) => v.name.toLowerCase().includes(q) || (v.water || '').toLowerCase().includes(q)).slice(0, 3);
    const render = (places, placeNote = '') => {
      out.innerHTML = `
        ${clubs.length ? `<h3>Clubs</h3>${clubs.map((c) => `<a class="result" href="#/club/${encodeURIComponent(c.id)}">${esc(c.name)}<small>${esc(c.state || '')}</small></a>`).join('')}` : ''}
        ${events.length ? `<h3>Regattas</h3>${events.map((e) => `<a class="result" href="#/regatta/${encodeURIComponent(e.id)}">${esc(e.name)}<small>${esc(e.start_date)} · ${esc(store.venueById.get(e.venue_id)?.name || '')}</small></a>`).join('')}` : ''}
        ${venues.length ? `<h3>Waters</h3>${venues.map((v) => `<a class="result" href="#/venue/${encodeURIComponent(v.id)}">${esc(v.name)}<small>${esc(v.city)}, ${esc(v.state)}</small></a>`).join('')}` : ''}
        ${places.length ? `<h3>Places</h3>${places.map((p) => `<button type="button" class="result" data-lat="${p.latitude}" data-lng="${p.longitude}">${esc(p.name)}<small>${esc([p.admin2, p.admin1].filter(Boolean).join(', '))}</small></button>`).join('')}` : ''}
        ${places.length ? '<p class="fine" style="padding:6px 10px">Place search by Open-Meteo, with location data from GeoNames (Creative Commons Attribution license).</p>' : ''}
        ${placeNote ? `<p class="fine" style="padding:8px 10px">${esc(placeNote)}</p>` : ''}
        ${!clubs.length && !events.length && !venues.length && !places.length && !placeNote ? '<p class="fine" style="padding:8px 10px">No matches.</p>' : ''}`;
      out.hidden = false;
      out.querySelectorAll('[data-lat]').forEach((b) => b.addEventListener('click', () => {
        close();
        input.value = b.textContent.trim().split('\n')[0];
        location.hash = `#/spot/${Number(b.dataset.lat).toFixed(4)},${Number(b.dataset.lng).toFixed(4)}`;
      }));
      out.querySelectorAll('a.result').forEach((a) => a.addEventListener('click', close));
    };
    render([], 'Searching places…');
    try {
      const places = await searchPlaces(input.value.trim());
      if (serial === searchSerial) render(places.slice(0, 5));
    } catch {
      if (serial === searchSerial) render([], 'Place search did not respond.');
    }
  };
  let t;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 220); });
  input.addEventListener('focus', () => { if (input.value.trim().length >= 2) run(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  $('search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    run();
  });
  document.addEventListener('click', (e) => { if (!$('search-form').contains(e.target)) close(); });
}

// ---- location
function locateMe(after) {
  if (!navigator.geolocation) { state.onNote('geo', 'Location is not available in this browser.'); return; }
  navigator.geolocation.getCurrentPosition((pos) => {
    ui.me = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    state.onNote('geo', null);
    focusOn(ui.me.lat, ui.me.lng, 9);
    after?.();
  }, () => {
    state.onNote('geo', 'Location was not shared. Search a place instead.');
    setTimeout(() => state.onNote('geo', null), 5000);
  }, { timeout: 10000, maximumAge: 300000 });
}

// ---- routing: every view has a shareable address
const VIEWS = { club: showClub, regatta: showRegatta, venue: showVenue, station: showStation };
const TAB_RENDER = { map: renderMapTab, regattas: renderRegattasTab, clubs: renderClubsTab, guide: renderGuideTab };

function setTab(tab) {
  ui.tab = tab;
  document.querySelectorAll('[data-tab]').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  TAB_RENDER[tab]();
  body().scrollTop = 0;
  if (phone()) setSnap(tab === 'map' ? 'peek' : 'full');
}

function showPinList(ids) {
  const clubs = ids.map((id) => store.clubById.get(id)).filter(Boolean);
  const el = $('detail');
  el.innerHTML = `<button class="back" type="button" data-close>${ico('back')} Back</button>
    <h2>${clubs.length} clubs at this pin</h2><p class="note" style="margin-top:6px">The directory gives these programs the same location.</p>
    <div class="mt">${clubs.map((c) => `<a class="card-btn" href="#/club/${encodeURIComponent(c.id)}"><span class="card-main"><span class="card-title">${esc(c.name)}</span><div class="card-sub">${esc(c.state || '')}</div></span></a>`).join('')}</div>`;
  el.hidden = false;
  body().inert = true;
  el.querySelector('[data-close]').addEventListener('click', closeDetail);
  if (phone()) setSnap('half');
}

function route() {
  const hash = decodeURIComponent(location.hash.slice(2));
  const [kind, ...rest] = hash.split('/');
  const id = rest.join('/');
  cancelPick();
  if (TAB_RENDER[kind]) {
    closeDetail();
    setTab(kind);
    if (id) $(`sec-${id}`)?.scrollIntoView({ block: 'start' });
    return;
  }
  // Sign-in, account and admin pages (prototype) don't need the map to be ready.
  if (ACCOUNT_VIEWS.includes(kind) && showAccountView(kind, id)) {
    if (phone()) setSnap('full');
    return;
  }
  if (!ui.mapReady) return;
  if (kind === 'spot') {
    const [lat, lng] = id.split(',').map(Number);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      showSpot(lat, lng);
      if (phone()) setSnap('half');
      focusOn(lat, lng, map.getZoom() < 7 ? 9 : map.getZoom());
    }
    return;
  }
  if (VIEWS[kind]) {
    if (kind === 'station' && !store.evidence) {
      store.evidenceReady.then(route);
      return;
    }
    const at = VIEWS[kind](id);
    if (at) {
      const layer = { club: 'clubs', regatta: 'regattas', venue: 'regattas', station: 'evidence' }[kind];
      if (!state.on[layer]) {
        setLayer(layer, true);
        if (layer === 'evidence') refreshEvidence();
        renderMapTab();
      }
      if (phone()) setSnap('half');
      if (Number.isFinite(at.lat) && Number.isFinite(at.lng)) focusOn(at.lat, at.lng);
      return;
    }
  }
  if (hash) location.hash = '#/map';
  else { closeDetail(); setTab('map'); }
}

function bindApp() {
  state.onPick = (p, coords) => {
    if (p.kind === 'club') {
      const c = store.clubById.get(p.id);
      if (c?.flags?.includes('shared_pin')) {
        const same = store.clubs.filter((x) => pinKey(x) === pinKey(c)).map((x) => x.id);
        if (same.length > 1) { showPinList(same); return; }
      }
      location.hash = `#/club/${encodeURIComponent(p.id)}`;
    } else if (p.kind === 'venue') {
      location.hash = `#/venue/${encodeURIComponent(p.id)}`;
    } else if (p.kind === 'station') {
      location.hash = `#/station/${encodeURIComponent(p.id)}`;
    } else if (p.kind === 'lab') {
      const lab = store.evidence.labs.find((l) => l.id === p.id);
      if (lab) showReport({ kind: 'lab', name: lab.name, description: `Lab sample ${lab.date}: ${lab.parameter} ${lab.raw} ${lab.unit || ''}. Historical water data, unless the date is this week.`, source: lab.source }, coords);
      if (phone()) setSnap('half');
    } else if (p.flood_status) {
      showGauge(p, coords);
      if (phone()) setSnap('half');
    } else if (p.kind === 'outfalls' || p.kind === 'blooms' || p.kind === 'wastewater') {
      showReport(p, coords);
      if (phone()) setSnap('half');
    }
  };
  state.onSpot = (lat, lng) => { location.hash = `#/spot/${lat.toFixed(4)},${lng.toFixed(4)}`; };
  $('btn-locate').addEventListener('click', () => locateMe());
  $('btn-usa').addEventListener('click', () => { fitUSA(); if (phone()) setSnap('peek'); });
  addEventListener('hashchange', () => { sessionStorage.setItem('r4hw.inapp', '1'); route(); });
  addEventListener('r4hw:account', () => { if (ui.tabReady) TAB_RENDER[ui.tab](); });
  addEventListener('r4hw:saved', () => { if (ui.tab === 'map') renderMapTab(); if (ui.tab === 'clubs') renderClubsTab(); });
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ui.installEvent = e; renderInstallBox(); });
  addEventListener('online', updateNetworkBanner);
  addEventListener('offline', updateNetworkBanner);
}

function updateNetworkBanner() {
  const b = $('status-banner');
  b.hidden = navigator.onLine;
  b.textContent = navigator.onLine ? '' : 'You’re offline. Clubs and regattas still work. Rain, alerts and water data need a connection, so saved readings may be old.';
  if (map) setTimeout(() => map.resize(), 50);
}

// ---- Pravaek V2 shared data: redraw what depends on it
function onSharedUpdate() {
  refreshClubs();
  refreshOpenClub();
  if (!$('detail').hidden) return;
  if (ui.tab === 'map') renderMapTab();
  if (ui.tab === 'clubs') {
    // Keep the filter box focused while someone is typing.
    if (document.activeElement?.id === 'club-q') $('club-list').innerHTML = clubRows();
    else renderClubsTab();
  }
}

function onRegattasUpdate() {
  refreshRegattas();
  if ($('detail').hidden && ['regattas', 'map'].includes(ui.tab)) TAB_RENDER[ui.tab]();
}

// Poll colours every refreshAfterSeconds (60 s) while the page is visible; stop in the background; refresh at
// once on return. A full snapshot is fetched again if the first one failed. Expiry is checked every 15 s so an
// expired colour drops to grey even if the network is down.
function pollShared() {
  let timer = null;
  let busy = true; // the first snapshot is already loading (start)
  const due = () => (store.shared?.refreshAfterSeconds || 60) * 1000;
  const tick = async () => {
    clearTimeout(timer);
    if (busy || document.visibilityState !== 'visible') return;
    busy = true;
    await (store.shared?.expiresAt && store.connections.size ? refreshColors() : loadShared());
    busy = false;
    onSharedUpdate();
    timer = setTimeout(tick, due());
  };
  store.sharedReady.then(() => { busy = false; timer = setTimeout(tick, due()); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); else clearTimeout(timer); });
  let last = sharedState();
  setInterval(() => {
    const now = sharedState();
    if (now !== last) { last = now; onSharedUpdate(); }
  }, 15000);
}

// A tab opened in the background has the wrong size at first. Until someone moves the map,
// keep the whole country in view as the window changes.
function keepUSAInView() {
  let moved = false;
  let timer;
  map.on('movestart', (e) => { if (e.originalEvent) moved = true; });
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (!moved && $('detail').hidden) fitUSA(); }, 200);
  }).observe($('map'));
}

async function start() {
  // ?embed=1: framed inside rowersforwater.org, so the site's own header carries the name and the action link.
  if (new URLSearchParams(location.search).has('embed')) document.documentElement.classList.add('embed');
  state.regattaWindow = 'all';
  bindSheet();
  if (phone()) setSnap('peek');
  bindApp();
  updateNetworkBanner();
  try {
    await loadStatic();
  } catch {
    body().innerHTML = '<h1>Could not load the data</h1><p class="lede">Check your connection and reload the page.</p>';
    return;
  }
  applyOverrides();
  hooks.snap = setSnap;
  renderAccountButton();
  bindSearch();
  store.evidenceReady = loadEvidence();
  store.evidenceReady.then(() => { if (ui.tab === 'clubs' && $('detail').hidden && document.activeElement?.id !== 'club-q') renderClubsTab(); });
  store.sharedReady = loadShared().then(onSharedUpdate);
  loadRegattasLive().then((ok) => { if (ok) onRegattasUpdate(); });
  pollShared();
  // The panel never waits for the map: lists and the guide work even if the map cannot load.
  const firstTab = decodeURIComponent(location.hash.slice(2)).split('/')[0];
  setTab(TAB_RENDER[firstTab] ? firstTab : 'map');
  ui.tabReady = true;
  if (ACCOUNT_VIEWS.includes(firstTab)) { route(); ui.earlyRoute = location.hash; }
  state.onNote('map', 'Loading the map…');
  try {
    await initMap();
  } catch {
    state.onNote('map', 'The base map did not load. Lists still work.');
    return;
  }
  state.onNote('map', null);
  ui.mapReady = true;
  keepUSAInView();
  if (state.on.rain) { renderRainBar(); ui.rainInfo = await setRainStep(state.rainStep); renderRainBar(); }
  fitUSA();
  if (ui.earlyRoute !== location.hash) route();
  await store.evidenceReady;
  refreshEvidence();
  if (ui.tab === 'map' && $('detail').hidden) renderMapTab();
}

start();

if ('serviceWorker' in navigator && !location.search.includes('nosw')) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
