// Pravaek V2 features drawn in the Outlook style: water status, source connections, predicted tides,
// air quality and overflow reports. The data and its rules come from Pravaek V2; the markup reuses the
// Outlook classes (.band, .signal, .stats, .rain-chart, .alert, .fine ...) plus a few in css/merged.css.
//
// Pravaek's own display rules are kept: the server's colour title and reason word for word; measured,
// predicted, estimated and advisory data never merged; missing data is never zero or green; AQI and tides
// say nothing about water quality.
import { AQI, CONNECTION_KIND, TONES } from './config.js';
import { airQualityAt, connectionsOf, overflowsAt, sharedState, statusOf, store, tidesFor } from './data.js';
import { iconURL } from './map.js';
import { esc, fmtAge, fmtMiles, fmtWhen, safeUrl } from './util.js';

const link = (url, label) => {
  const safe = safeUrl(url);
  return safe ? `<a href="${esc(safe)}" target="_blank" rel="noopener">${esc(label)}</a>` : esc(label);
};

// ---- water status
// Pravaek's reason text is kept word for word; only ISO timestamps inside it are put into local time.
const readable = (text = '') => String(text).replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, (iso) => fmtWhen(iso));

export function renderStatus(el, club) {
  if (!el) return;
  const s = statusOf(club.id);
  if (s.state === 'checking') {
    el.innerHTML = '<p class="note">Checking for a water-quality flag or reading…</p>';
    return;
  }
  if (s.state === 'unavailable' || s.state === 'expired') {
    const was = s.state === 'expired' && s.expiredTone && s.expiredTone !== 'unknown' ? ' The last status has expired, so it isn’t shown as current.' : '';
    el.innerHTML = `<div class="band club-status status-unknown"><img class="signal-ico" alt="" src="${iconURL.drop('unknown')}"><div><b>No current data</b><p class="small" style="margin-top:4px">The map’s water status didn’t load or is out of date.${esc(was)} Gray means unknown. It doesn’t mean clean.</p></div></div>`;
    return;
  }
  const checked = s.evaluatedAt ? `Checked ${fmtWhen(s.evaluatedAt)} (${fmtAge(s.evaluatedAt)}).` : '';
  if (s.tone === 'unknown') {
    el.innerHTML = `<div class="band club-status status-unknown"><img class="signal-ico" alt="" src="${iconURL.drop('unknown')}"><div>
      <b>No current water-quality flag or reading</b>
      <p class="small" style="margin-top:4px">No agency has posted a flag for this club, and no recent public sample is close enough to use. Gray means unknown. It doesn’t mean clean.</p></div></div>
      <p class="fine mt">${esc(checked)} <a href="#/guide/help">Help fill the gap</a></p>`;
    return;
  }
  if (s.agency) {
    el.innerHTML = `<div class="band club-status status-${esc(s.tone)}"><img class="signal-ico" alt="" src="${iconURL.drop(s.tone)}"><div>
      <b>Flag posted by ${s.setByUrl ? link(s.setByUrl, s.setBy) : esc(s.setBy)}</b>
      ${s.reason ? `<p class="small" style="margin-top:4px">“${esc(readable(s.reason))}”</p>` : ''}
      <p class="small" style="margin-top:4px">The color is the agency’s, not ours. It covers the station the agency names, which may not be your launch.</p></div></div>
      <p class="fine mt">${esc(checked)} Matched to this club by the map’s rules.</p>`;
    return;
  }
  el.innerHTML = `<div class="band club-status status-context"><img class="signal-ico" alt="" src="${iconURL.drop('context')}"><div>
      <b>Public data near this club, no agency flag</b>
      ${s.reason ? `<p class="small" style="margin-top:4px">${esc(readable(s.reason))}</p>` : ''}
      <p class="small" style="margin-top:4px">${s.dataFrom ? `Data from ${s.dataUrl ? link(s.dataUrl, s.dataFrom) : esc(s.dataFrom)}. ` : ''}The map’s own rule picked out this reading. No agency made a call here, so it has no color.</p></div></div>
      <p class="fine mt">${esc(checked)}</p>`;
}

// ---- source connections
const kindLabel = (k) => CONNECTION_KIND[k] || k;

function connectionRow(c) {
  const bits = [kindLabel(c.kind), c.scope];
  if (c.station && !/^[0-9a-f-]{30,}$/i.test(c.station)) bits.push(`station ${c.station}`);
  if (c.waterbody) bits.push(c.waterbody);
  if (c.collectedAt) bits.push(`collected ${c.collectedAt}`);
  if (c.km != null) bits.push(`${fmtMiles(c.km)} away`);
  if (c.sourceState && c.sourceState !== 'ok') bits.push(`source ${c.sourceState}`);
  return `<div class="signal"><span class="conn-kind kind-${esc(c.kind)}" aria-hidden="true"></span><div>
    <div class="signal-name">${link(c.sourceUrl, c.sourceName)}</div>
    <div class="signal-sub">${esc(bits.filter(Boolean).join(' · '))}.</div>
    ${c.basis ? `<div class="signal-sub">${esc(c.basis)}</div>` : ''}
  </div></div>`;
}

export function renderConnections(el, club) {
  if (!el) return;
  const state = sharedState();
  const list = connectionsOf(club.id);
  if (!list.length) {
    el.innerHTML = state === 'checking' ? '<p class="note">Loading source connections…</p>'
      : state === 'unavailable' ? '<p class="note">Source connections did not load. They come with the water status.</p>'
        : '<p class="note">No sources are connected to this club yet.</p>';
    return;
  }
  // NOAA weather is connected to every club (it drives the rain rule); list it once, last.
  const eligible = list.filter((c) => c.setsColor && c.sourceId !== 'noaa-weather');
  const context = list.filter((c) => !c.setsColor);
  const weather = list.find((c) => c.sourceId === 'noaa-weather');
  const shown = context.slice(0, 5);
  el.innerHTML = `
    ${eligible.length ? `<h4 class="filter-label" style="margin-top:0">Can set this club’s color</h4>${eligible.map(connectionRow).join('')}` : ''}
    ${shown.length ? `<h4 class="filter-label"${eligible.length ? '' : ' style="margin-top:0"'}>Nearby context, never sets the color</h4>${shown.map(connectionRow).join('')}${context.length > shown.length ? `<p class="fine">${context.length - shown.length} more nearby records not listed.</p>` : ''}` : ''}
    ${weather ? `<p class="fine mt">Weather: ${link(weather.sourceUrl, weather.sourceName)} at the club coordinates, used for the rain rule.</p>` : ''}
    <p class="fine mt">A connection means eligible evidence, not a current result. Measured samples, model estimates, predictions and official advisories stay separate.</p>`;
}

// ---- predicted tides (clubs with a recorded NOAA station only)
// A smooth curve through NOAA's high and low predictions, drawn like the Outlook rain chart: brand blue,
// gold NOW line. Times are in the club's recorded tide time zone.
function tideChart(preds, zone, now) {
  const W = 340; const H = 132; const top = 22; const base = 96;
  const from = now - 6 * 3600e3; const to = now + 30 * 3600e3;
  const pts = preds.map((p) => ({ t: Date.parse(p.time), h: p.height, type: p.type })).filter((p) => Number.isFinite(p.t) && Number.isFinite(p.h)).sort((a, b) => a.t - b.t);
  const i0 = Math.max(0, pts.findIndex((p) => p.t >= from) - 1);
  let i1 = pts.findIndex((p) => p.t > to); if (i1 < 0) i1 = pts.length - 1;
  const span = pts.slice(i0, i1 + 1);
  if (span.length < 2 || span[0].t > now || span[span.length - 1].t < now) return null;
  // Between a high and a low the level follows a half cosine, the usual way to draw tide predictions.
  const level = (t) => {
    for (let i = 0; i + 1 < span.length; i++) {
      const a = span[i]; const b = span[i + 1];
      if (t >= a.t && t <= b.t) return a.h + (b.h - a.h) * (1 - Math.cos(Math.PI * (t - a.t) / (b.t - a.t))) / 2;
    }
    return null;
  };
  const hs = span.map((p) => p.h);
  const lo = Math.min(...hs); const hi = Math.max(...hs);
  const x = (t) => ((t - from) / (to - from)) * W;
  const y = (h) => base - ((h - lo) / Math.max(0.1, hi - lo)) * (base - top);
  const path = [];
  for (let t = Math.max(from, span[0].t); t <= Math.min(to, span[span.length - 1].t); t += 15 * 60e3) {
    const v = level(t); if (v != null) path.push(`${path.length ? 'L' : 'M'}${x(t).toFixed(1)} ${y(v).toFixed(1)}`);
  }
  const fmt = (t, o) => new Intl.DateTimeFormat('en-US', { timeZone: zone, ...o }).format(new Date(t));
  const marks = span.filter((p) => p.t >= from && p.t <= to).map((p) => {
    const cx = x(p.t); const cy = y(p.h);
    const ty = p.type === 'H' ? cy - 7 : cy + 15;
    const anchor = cx < 24 ? 'start' : cx > W - 24 ? 'end' : 'middle';
    return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3" fill="#0F4068"/><text x="${cx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anchor}" font-size="10" font-weight="700" fill="#0F4068">${p.type === 'H' ? 'H' : 'L'} ${esc(fmt(p.t, { hour: 'numeric', minute: '2-digit' }))}</text>`;
  }).join('');
  // Midnight lines, so "today" and "tomorrow" read at a glance.
  const days = [];
  const dayOf = (t) => fmt(t, { year: 'numeric', month: '2-digit', day: '2-digit' });
  for (let t = from; t <= to; t += 3600e3) if (dayOf(t) !== dayOf(t - 3600e3)) days.push(t);
  const dayLines = days.map((t) => `<line x1="${x(t).toFixed(1)}" x2="${x(t).toFixed(1)}" y1="${top - 8}" y2="${base}" stroke="#E4DCD3" stroke-dasharray="3 3"/><text x="${(x(t) + 4).toFixed(1)}" y="${base + 15}" font-size="10" fill="#5d5a55">${esc(fmt(t, { weekday: 'short' }))}</text>`).join('');
  const nowV = level(now);
  const nowLine = `<line x1="${x(now)}" x2="${x(now)}" y1="8" y2="${base}" stroke="#D1A94A" stroke-width="2"/><text x="${x(now)}" y="7" text-anchor="middle" font-size="10" font-weight="700" fill="#514941">NOW</text>${nowV != null ? `<circle cx="${x(now)}" cy="${y(nowV).toFixed(1)}" r="5" fill="#D1A94A" stroke="#fff" stroke-width="2"/>` : ''}`;
  return `<div class="rain-chart tide-chart"><svg viewBox="0 0 ${W} ${H - 10}" role="img" aria-label="Predicted tide curve from six hours ago to thirty hours ahead">
    <line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="#E4DCD3"/>${dayLines}
    <path d="${path.join('')}" fill="none" stroke="#1B629D" stroke-width="2.5" stroke-linejoin="round"/>
    ${marks}${nowLine}</svg></div>`;
}

function inWords(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60); const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export async function renderTides(el, club) {
  if (!el || !club.tide) return;
  const t = club.tide;
  const zone = t.zone || 'UTC';
  el.innerHTML = '<p class="note">Loading NOAA tide predictions…</p>';
  const noaa = `https://tidesandcurrents.noaa.gov/noaatidepredictions.html?id=${encodeURIComponent(t.station)}&clock=12hour&timeZone=lst_ldt`;
  try {
    const d = await tidesFor(club);
    const now = Date.now();
    const preds = (d.predictions || []).filter((p) => ['H', 'L'].includes(p.type));
    const upcoming = preds.filter((p) => Date.parse(p.time) >= now).sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
    const fmt = (time, o) => new Intl.DateTimeFormat('en-US', { timeZone: zone, ...o }).format(new Date(time));
    const zoneName = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' }).formatToParts(new Date(now)).find((p) => p.type === 'timeZoneName')?.value || zone;
    const next = upcoming.slice(0, 2);
    if (!next.length) {
      el.innerHTML = `<p class="note">No upcoming tide predictions were returned. Check ${link(noaa, 'NOAA')} directly.</p>`;
      return;
    }
    const chart = tideChart(preds, zone, now);
    el.innerHTML = `
      <div class="stats">${next.map((p) => `<div class="stat"><b>${esc(fmt(p.time, { hour: 'numeric', minute: '2-digit' }))}</b><span>${p.type === 'H' ? 'High' : 'Low'} tide, ${esc(Number(p.height).toFixed(1))} ft · in ${esc(inWords(Date.parse(p.time) - now))}</span></div>`).join('')}</div>
      ${chart || ''}
      <details class="mt"><summary>More tide times</summary>
        <table class="rain-table"><tbody>${upcoming.slice(0, 8).map((p) => `<tr><th scope="row">${esc(fmt(p.time, { weekday: 'short', month: 'short', day: 'numeric' }))}</th><td>${esc(fmt(p.time, { hour: 'numeric', minute: '2-digit' }))}</td><td>${p.type === 'H' ? 'High' : 'Low'} ${esc(Number(p.height).toFixed(1))} ft</td></tr>`).join('')}</tbody></table>
      </details>
      <p class="fine mt">Predicted water levels (MLLW) at ${link(noaa, t.name || `NOAA station ${t.station}`)}, not a live measurement or current speed. Times at your dock may differ. ${esc(zoneName)}.${t.dock ? ` Rowing location: ${t.matchSource ? link(t.matchSource, t.dock) : esc(t.dock)}.` : ''}${d.checkedAt ? ` Checked ${esc(fmtWhen(d.checkedAt))}.` : ''}</p>`;
  } catch {
    el.innerHTML = `<p class="note">NOAA tide predictions did not load. Use ${link(noaa, 'NOAA’s tide page')} for this station.</p>`;
  }
}

// ---- air quality (AirNow, nearby reporting area)
export async function renderAirQuality(el, lat, lng) {
  if (!el) return;
  el.innerHTML = '<p class="note">Checking AirNow…</p>';
  try {
    const d = await airQualityAt(lat, lng);
    const age = Date.now() - Date.parse(d.observedAt);
    // Pravaek's freshness rule: a current, whole-number reading no more than three hours old.
    const known = d.status === 'current' && Number.isInteger(d.value) && age >= -300000 && age <= 3 * 3600e3 && AQI[d.tone];
    const cat = known ? AQI[d.tone] : null;
    el.innerHTML = `
      <div class="aqi-row">
        <span class="aqi-badge" style="--aqi:${cat ? cat.color : '#d8d4ce'};--aqi-ink:${cat ? cat.ink : '#111'}">${known ? esc(d.value) : '—'}</span>
        <div><b>${esc(known ? d.label || cat.label : 'No current data')}</b>
        <p class="small">${known ? `AQI ${esc(cat.range)}${d.pollutant ? ` · ${esc(d.pollutant)}` : ''} · observed ${esc(fmtAge(d.observedAt))}` : 'No AirNow reading from the last three hours for a nearby reporting area.'}</p></div>
      </div>
      <p class="fine mt">${d.area ? `AirNow reporting area ${esc(d.area)}${d.state ? `, ${esc(d.state)}` : ''}${Number.isFinite(d.distanceKm) ? `, ${esc(fmtMiles(d.distanceKm))} away` : ''}. ` : ''}Hourly regional air quality, not a reading at the dock, and separate from water quality. ${link('https://www.airnow.gov/aqi/aqi-basics/', 'What AQI numbers mean')}.</p>`;
  } catch {
    el.innerHTML = '<p class="note">AirNow did not respond. Do not read this as good air.</p>';
  }
}

// ---- overflow reports
function overflowEvent(e) {
  const name = e.area || e.name || e.location || 'Reported overflow';
  const when = e.reportedDate || e.start || e.time || null;
  const status = e.status || (e.active ? 'Active now' : e.recent ? 'Recent' : e.unknown ? 'Status unknown' : '');
  const dist = Number.isFinite(e.distanceMiles) ? ` · ${e.distanceMiles.toFixed(1)} mi away` : '';
  return `<div class="alert ${/active/i.test(status) ? '' : 'minor'}"><b>${esc(name)}</b>${esc(status)}${when ? ` · reported ${esc(fmtWhen(when))}` : ''}${esc(dist)}</div>`;
}

export async function renderOverflows(el, lat, lng, clubId) {
  if (!el) return;
  el.innerHTML = '<p class="note">Checking sewer overflow reports…</p>';
  try {
    const d = await overflowsAt(lat, lng, clubId);
    if (!d.coverage) {
      el.innerHTML = `<p>${esc(d.notice || 'No automatic overflow feed is connected for this area.')}</p><p class="fine mt">No feed is not the same as no overflow. Turn on Sewer outfalls and Wastewater plants on the map for locations on file.</p>`;
      return;
    }
    let html = d.title ? `<p><b>${esc(d.title)}</b></p>` : '';
    if (d.advisory) html += `<div class="alert ${d.advisory.noAdvisory ? 'minor' : ''}"><b>${d.advisory.noAdvisory ? 'No current advisory' : 'Current advisory'}</b>${esc(d.advisory.text || '')}</div>`;
    for (const f of d.feeds || []) {
      if (f.error) { html += `<p class="note mt">${esc(f.name || f.provider)}: the official source did not answer (${esc(f.error)}).</p>`; continue; }
      html += f.events?.length ? f.events.slice(0, 5).map(overflowEvent).join('') : `<p class="note mt">${link(f.url, f.name || f.provider)}: no reports naming this water.</p>`;
    }
    if (Array.isArray(d.events)) html += d.events.length ? d.events.slice(0, 5).map(overflowEvent).join('') : '<p class="note mt">No overflow reported within the feed’s radius.</p>';
    el.innerHTML = `${html}<p class="fine mt">${esc(d.notice || '')} ${d.source ? link(d.source, 'Source') : ''}${d.checkedAt ? ` Checked ${esc(fmtWhen(d.checkedAt))}.` : ''}</p>`;
  } catch {
    el.innerHTML = '<p class="note">Overflow reports did not load. Do not read this as “no overflow”.</p>';
  }
}

// ---- small summary for lists and the map legend
export function statusTag(id) {
  const s = statusOf(id);
  if (s.tone === 'unknown') return '';
  return `<span class="tag tone-tag" style="--t:${TONES[s.tone].color}">${s.agency ? 'Agency flag' : 'Public data nearby'}</span>`;
}

export function statusCounts() {
  const counts = { ok: 0, caution: 0, avoid: 0, context: 0 };
  for (const c of store.clubs) {
    const t = statusOf(c.id).tone;
    if (t in counts) counts[t]++;
  }
  return counts;
}
