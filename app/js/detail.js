// Detail views for a club, venue, regatta, station, gauge or any spot on the map.
// Each section loads on its own: a slow or failed feed shows its own message, and missing data stays visibly missing.
// Conditions version: water quality comes first on every page, and the old rowing outlook (good / caution /
// not recommended) is replaced by a plain "Today's conditions" block that names a source for every figure.
import { FLOOD, PRAVAEK_SITE, TONES } from './config.js';
import { alertsAt, flagFor, forecastAt, impairedNear, measurementsFor, nearestEvidence, nearestGauge, conditionsOn, stationById, statusOf, store, usgsNear, watershedAt } from './data.js';
import { compass, describeWeek, elsewhere, fmtHour } from './conditions.js';
import { renderAirQuality, renderConnections, renderOverflows, renderStatus, renderTides, statusTag } from './pravaek.js';
import { renderClubReports } from './reports.js';
import { renderClubExtras } from './account.js';
import { iconURL, setPick, showWatershed, venueSummary } from './map.js';
import { esc, fmtAge, fmtValue, fmtDateRange, fmtMiles, fmtWhen, daysUntil, haversineKm, icsFor, isoDay, labTone, measurementTone, normalizeFlood, regattaPhase, safeUrl, stationSignal, waterBasisLabel } from './util.js';

const $ = (id) => document.getElementById(id);
const ico = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const ext = (url, label, cls = 'pill ghost small') => {
  const safe = safeUrl(url);
  return safe ? `<a class="${cls}" href="${esc(safe)}" target="_blank" rel="noopener">${esc(label)} ${ico('out')}</a>` : '';
};
const link = (url, label) => {
  const safe = safeUrl(url);
  return safe ? `<a href="${esc(safe)}" target="_blank" rel="noopener">${esc(label)}</a>` : esc(label);
};

export const prefs = {
  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window: keep working without saving */ }
  },
};

export function isSaved(id) {
  return prefs.read('r4hw.saved', []).includes(id);
}

function toggleSaved(id) {
  const list = prefs.read('r4hw.saved', []);
  const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  prefs.write('r4hw.saved', next);
  return next.includes(id);
}

// ---- section: rain and weather
function rainChart(days) {
  const W = 340; const H = 120; const top = 18; const base = 92;
  const max = Math.max(0.25, ...days.map((d) => d.total));
  const n = days.length;
  const slot = W / n;
  const bar = Math.min(24, slot - 4);
  const y = (v) => base - (v / max) * (base - top);
  const label = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'narrow', timeZone: 'UTC' });
  const bars = days.map((d, i) => {
    const x = i * slot + (slot - bar) / 2;
    const known = d.known > 0;
    const h = known ? Math.max(d.total > 0 ? 3 : 0, base - y(d.total)) : 0;
    const r = Math.min(4, h);
    const fill = d.kind === 'observed' ? '#1B629D' : '#5B9BD0';
    const path = h > 0 ? `M${x} ${base}V${base - h + r}Q${x} ${base - h} ${x + r} ${base - h}H${x + bar - r}Q${x + bar} ${base - h} ${x + bar} ${base - h + r}V${base}Z` : '';
    const when = new Date(`${d.day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
    const value = known ? `${d.total.toFixed(2)} in` : 'no data';
    const tag = d.kind === 'observed' ? 'past, model estimate' : d.kind === 'today' ? 'today, part estimate and part forecast' : 'forecast';
    return `<g data-tip="${esc(`${when}: ${value}, ${tag}`)}" tabindex="0" role="img" aria-label="${esc(`${when}: ${value}, ${tag}`)}">
      <rect x="${i * slot}" y="0" width="${slot}" height="${H}" fill="transparent"/>
      ${path ? `<path d="${path}" fill="${fill}"/>` : ''}
      ${!known ? `<text x="${x + bar / 2}" y="${base - 4}" text-anchor="middle" font-size="10" fill="#8b929a">–</text>` : ''}
      <text x="${x + bar / 2}" y="${base + 15}" text-anchor="middle" font-size="11" font-weight="${d.kind === 'today' ? 700 : 500}" fill="${d.kind === 'today' ? '#0F4068' : '#5d5a55'}">${label(d.day)}</text>
    </g>`;
  }).join('');
  const peak = days.reduce((a, b) => (b.total > a.total ? b : a), days[0]);
  const peakIndex = days.indexOf(peak);
  const peakLabel = peak.total > 0 ? `<text x="${peakIndex * slot + slot / 2}" y="${y(peak.total) - 5}" text-anchor="middle" font-size="11" font-weight="700" fill="#111">${peak.total.toFixed(2)}"</text>` : '';
  const todayIndex = days.findIndex((d) => d.kind === 'today');
  const nowLine = todayIndex >= 0 ? `<line x1="${todayIndex * slot + slot / 2}" x2="${todayIndex * slot + slot / 2}" y1="8" y2="${base}" stroke="#D1A94A" stroke-width="2"/><text x="${todayIndex * slot + slot / 2}" y="7" text-anchor="middle" font-size="10" font-weight="700" fill="#514941">NOW</text>` : '';
  return `<div class="rain-chart">
    <svg viewBox="0 0 ${W} ${H - 6}" role="group" aria-label="Daily rainfall, three days back and seven days ahead">
      <line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="#E4DCD3"/>
      ${nowLine}${bars}${peakLabel}
    </svg><div class="tip" hidden></div></div>`;
}

function bindChartTips(root) {
  const chart = root.querySelector('.rain-chart');
  if (!chart) return;
  const tip = chart.querySelector('.tip');
  const show = (g) => {
    const box = g.getBoundingClientRect();
    const host = chart.getBoundingClientRect();
    tip.textContent = g.dataset.tip;
    tip.hidden = false;
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(host.width - half, Math.max(half, box.left - host.left + box.width / 2))}px`;
    tip.style.top = '12px';
  };
  chart.querySelectorAll('g[data-tip]').forEach((g) => {
    g.addEventListener('pointerenter', () => show(g));
    g.addEventListener('focus', () => show(g));
    g.addEventListener('click', () => show(g));
  });
  chart.addEventListener('pointerleave', () => { tip.hidden = true; });
}

const windowText = (w) => (w.expected === 0 || w.known === 0 ? 'no data' : `${w.total.toFixed(2)} in${w.complete ? '' : ' (partial)'}`);

async function renderWeather(el, lat, lng, { eventStart, eventEnd } = {}) {
  el.innerHTML = '<p class="note">Loading rain and wind…</p>';
  try {
    const w = await forecastAt(lat, lng);
    const c = w.current || {};
    let forecastNote = '';
    if (eventStart) {
      const d = daysUntil(eventStart);
      if (d > 6) forecastNote = `<p class="note mt">The forecast reaches 7 days ahead. This event is ${d} days away, so check back closer to race day.</p>`;
      else if (d >= 0) {
        const racing = w.days.filter((x) => x.day >= eventStart && x.day <= eventEnd);
        if (racing.length) forecastNote = `<p class="note mt"><b>Race days:</b> ${racing.map((x) => `${new Date(`${x.day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })} ${x.total.toFixed(2)} in`).join(', ')} forecast.</p>`;
      }
    }
    el.innerHTML = `
      ${w.saved ? `<div class="alert minor"><b>Saved copy</b>You’re offline. This is the forecast saved ${esc(fmtWhen(w.checkedAt))}, so conditions may have changed.</div>` : ''}
      <div class="stats">
        <div class="stat"><b>${esc(windowText(w.past72))}</b><span>Rain, past 72 hours</span></div>
        <div class="stat"><b>${esc(windowText(w.next48))}</b><span>Rain, next 48 hours</span></div>
        <div class="stat"><b>${c.temperature_2m != null ? `${Math.round(c.temperature_2m)}°F` : 'No data'}</b><span>Air temperature${w.saved ? ' when saved' : ' now'}</span></div>
        <div class="stat"><b>${c.wind_speed_10m != null ? `${Math.round(c.wind_speed_10m)} mph` : 'No data'}</b><span>Wind${c.wind_gusts_10m != null ? `, gusts ${Math.round(c.wind_gusts_10m)} mph` : ''}</span></div>
      </div>
      ${rainChart(w.days)}
      <div class="rain-key"><span><i style="background:#1B629D"></i>Past days</span><span><i style="background:#5B9BD0"></i>Today and forecast</span></div>
      ${forecastNote}
      <details class="mt"><summary>See the numbers</summary>
        <table class="rain-table"><tbody>${w.days.map((d) => `<tr><th scope="row">${esc(new Date(`${d.day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }))}</th><td>${d.known ? `${d.total.toFixed(2)} in` : 'no data'}</td><td>${d.kind === 'observed' ? 'past' : d.kind === 'today' ? 'today' : 'forecast'}</td></tr>`).join('')}</tbody></table>
      </details>
      <p class="fine mt">Grid model estimates for this point from ${link('https://open-meteo.com/', 'Open-Meteo')}, checked ${esc(fmtWhen(w.checkedAt))}. Rain is context, not a water-quality rating. Runoff can raise bacteria for days after a storm, and how fast depends on the water body.</p>`;
    bindChartTips(el);
  } catch {
    el.innerHTML = '<p class="note">Rain and wind data did not load. Check your connection and try again.</p>';
  }
}

async function renderAlerts(el, lat, lng) {
  el.innerHTML = '<p class="note">Checking National Weather Service alerts…</p>';
  try {
    const alerts = await alertsAt(lat, lng);
    const checked = fmtWhen(Date.now());
    const lightning = `<div class="row mt">${ext('https://www.lightningmaps.org/', 'Live lightning map')}${ext('https://www.weather.gov/safety/lightning-tips', 'Lightning safety')}</div>`;
    if (!alerts.length) {
      el.innerHTML = `<p>No active watches, warnings or advisories at this point.</p><p class="fine">National Weather Service, checked ${esc(checked)}.</p>${lightning}`;
      return;
    }
    el.closest('details.fold')?.setAttribute('open', '');
    el.innerHTML = alerts.map((a) => `<div class="alert ${/Minor|Unknown/.test(a.severity) ? 'minor' : ''}"><b>${esc(a.event)}</b>${esc(a.headline || '')}${a.ends || a.expires ? `<div class="fine">Until ${esc(fmtWhen(a.ends || a.expires))}</div>` : ''}</div>`).join('') + `<p class="fine mt">National Weather Service, checked ${esc(checked)}.</p>${lightning}`;
  } catch {
    el.innerHTML = '<p class="note">National Weather Service alerts did not load. Do not read this as “no alerts”.</p>';
  }
}

function floodLine(g) {
  const status = normalizeFlood(g.status);
  const def = FLOOD[status];
  const reading = g.observed && g.observed !== '-999' ? `${g.observed} ${g.units || ''}`.trim() : 'no current reading';
  const stage = g.flood && g.flood !== '-999' ? `, flood stage ${g.flood} ${g.units || ''}` : '';
  return `<div class="signal"><span class="tri" style="border-bottom-color:${def.color};margin-top:4px"></span><div>
    <div class="signal-name">${link(g.url, `${g.location}${g.waterbody ? `, ${g.waterbody}` : ''}`)}</div>
    <div class="signal-sub">${esc(def.label)}. ${esc(reading)}${esc(stage)}. ${esc(fmtMiles(g.km))} away. Reported ${esc(g.obstime ? `${g.obstime} UTC` : 'time not given')}.</div>
  </div></div>`;
}

const USGS_NAME = { '00060': 'Flow', '00010': 'Water temperature' };

async function renderRiver(el, lat, lng) {
  el.innerHTML = '<p class="note">Looking for river gauges nearby…</p>';
  const [gauges, sensors] = await Promise.allSettled([nearestGauge(lat, lng), usgsNear(lat, lng)]);
  let html = '';
  if (gauges.status === 'fulfilled') {
    html += gauges.value.length ? gauges.value.map(floodLine).join('') : '<p class="note">No NOAA flood gauge within about 20 miles.</p>';
  } else {
    html += '<p class="note">The NOAA gauge feed did not respond.</p>';
  }
  if (sensors.status === 'fulfilled' && sensors.value.length) {
    html += '<h4 class="filter-label">USGS sensors nearby</h4>' + sensors.value.map((s) => {
      const lines = s.readings.map((r) => {
        const celsius = r.code === '00010' && /deg ?c/i.test(r.unit || '');
        const value = celsius ? `${Math.round(r.value * 9 / 5 + 32)}°F` : `${Number(r.value).toLocaleString('en-US')} ${r.unit || ''}`;
        return `${USGS_NAME[r.code] || r.code}: ${value} (${fmtAge(r.time)})`;
      }).join(' · ');
      return `<div class="signal"><div><div class="signal-name">${link(`https://waterdata.usgs.gov/monitoring-location/${s.id}/`, s.name || s.id)}</div><div class="signal-sub">${esc(lines)}. ${esc(fmtMiles(s.km))} away. Provisional data.</div></div></div>`;
    }).join('');
  }
  el.innerHTML = `${html}<p class="fine mt">Readings describe the gauge, not your dock. Use them as context.</p>`;
}

function evidenceRow(r, go = true) {
  if (r.type === 'station') {
    const sig = stationSignal(r.item);
    const sub = `${sig.label}. ${r.item.observed_at ? `Reading ${fmtAge(r.item.observed_at)}` : 'No reading time'}. ${fmtMiles(r.km)} away.`;
    return `<button class="signal" type="button" data-go="#/station/${encodeURIComponent(r.item.station_id)}"><img class="signal-ico" alt="" src="${iconURL.drop(sig.tone)}"><span><span class="signal-name">${esc(r.item.name)}</span><br><span class="signal-sub">${esc(sub)}</span></span></button>`;
  }
  const tone = labTone(r.item);
  const when = r.item.date ? String(r.item.date).slice(0, 10) : 'date not reported';
  return `<div class="signal"><img class="signal-ico" alt="" src="${iconURL.drop(tone)}"><div><div class="signal-name">${link(r.item.source, r.item.name)}</div><div class="signal-sub">Lab sample ${esc(when)}: ${esc(r.item.parameter)} ${esc(r.item.raw)} ${esc(r.item.unit || '')}. ${esc(fmtMiles(r.km))} away.${tone === 'historic' ? ' Historical water data.' : ''}</div></div></div>`;
}

// When nothing is nearby we say so. The client wants the gap visible: it shows why more partners are needed.
const tipMail = (place) => `mailto:lauren@rowersforwater.org?subject=${encodeURIComponent(`Water data source${place ? ` near ${place}` : ''}`)}&body=${encodeURIComponent('Where the data comes from (link):\nWhat it measures:\nHow often:\n')}`;

async function renderEvidence(el, lat, lng, place) {
  el.innerHTML = '<p class="note">Loading water samples and sensors…</p>';
  await store.evidenceReady;
  const rows = nearestEvidence(lat, lng);
  if (!rows.length) {
    el.innerHTML = `<div class="band-soft"><p><b>No sensor or lab sample within 25 miles in our sources.</b></p>
      <p class="note mt">Most clubs on this map have no public sample or sensor nearby, so a gap like this is common. It doesn’t mean the water is clean.</p>
      <div class="row mt"><a class="pill small" href="#/guide/help">Ask for testing here</a><a class="pill ghost small" href="${esc(tipMail(place))}">Tell us about a data source</a></div></div>`;
    return;
  }
  el.innerHTML = `${rows.map((r) => evidenceRow(r)).join('')}<p class="fine mt">This data was not collected at this dock. It comes from public online sources, and each reading follows its source’s own safety guidelines.</p>`;
  el.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { location.hash = b.dataset.go; }));
}

function renderWatershed(el, lat, lng, huc8, name) {
  const clubCount = huc8 ? store.clubs.filter((c) => c.huc8 === huc8).length : 0;
  const venues = huc8 ? store.venues.filter((v) => v.huc8 === huc8) : [];
  if (huc8) {
    el.innerHTML = `<p><b>${esc(name)}</b> watershed <span class="muted">(HUC8 ${esc(huc8)})</span></p>
      <p class="note mt">${clubCount} ${clubCount === 1 ? 'club' : 'clubs'} and ${venues.length} regatta ${venues.length === 1 ? 'venue' : 'venues'} on this map share this watershed.</p>
      <p class="fine mt">USGS Watershed Boundary Dataset.</p>`;
  } else {
    el.innerHTML = '<p class="note">Looking up the watershed…</p>';
  }
  watershedAt(lat, lng, true).then((f) => {
    if (!f) {
      if (!huc8) el.innerHTML = '<p class="note">USGS has no watershed polygon at this point.</p>';
      return;
    }
    showWatershed(f);
    if (!huc8) el.innerHTML = `<p><b>${esc(f.properties.name)}</b> watershed <span class="muted">(HUC8 ${esc(f.properties.huc8)})</span></p><p class="fine mt">USGS Watershed Boundary Dataset.</p>`;
  }).catch(() => {
    if (!huc8) el.innerHTML = '<p class="note">The USGS watershed lookup did not respond.</p>';
  });
}

function eventRow(e, showVenue = true) {
  const phase = regattaPhase(e);
  const d = new Date(`${e.start_date}T12:00:00`);
  const days = daysUntil(e.start_date);
  const cls = phase === 'past' || phase === 'cancelled' ? 'is-past' : days <= 30 ? 'is-soon' : '';
  const v = store.venueById.get(e.venue_id);
  const tags = [];
  if (phase === 'cancelled') tags.push('<span class="tag off">Canceled</span>');
  if (phase === 'now') tags.push('<span class="tag gold">Racing now</span>');
  if (e.verification_status === 'date confirmed') tags.push('<span class="tag navy">Date confirmed</span>');
  if (e.verification_status === 'date conflict') tags.push('<span class="tag warn">Dates differ</span>');
  return `<a class="card-btn" href="#/regatta/${encodeURIComponent(e.id)}">
    <span class="date-block ${cls}"><span>${esc(d.toLocaleDateString('en-US', { month: 'short' }))}</span><b>${d.getDate()}</b></span>
    <span class="card-main"><span class="card-title">${esc(e.name)}</span>
    ${showVenue ? `<div class="card-sub">${esc(v?.name || '')}${v?.state && !(v.name || '').endsWith(v.state) ? `, ${esc(v.state)}` : ''}</div>` : `<div class="card-sub">${esc(fmtDateRange(e.start_date, e.end_date))}</div>`}
    ${tags.join('')}</span></a>`;
}
export { eventRow };

// ---- conditions: facts for the day, with a source on every line, and no call on whether to row
const RAIN_AFTER_IN = 0.1; // City of Long Beach: avoid water contact for 72 hours after 0.1 in or more

const dayName = (d, long = false) => (d.isToday ? 'Today' : new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: long ? 'long' : 'short', timeZone: 'UTC' }));
const r0 = (n) => Math.round(n);
const windRange = (f) => (r0(f.windMin) === r0(f.windMax) ? `${r0(f.windMax)} mph` : `${r0(f.windMin)}–${r0(f.windMax)} mph`);

// The nearest fresh water-temperature reading within about 5 miles, from USGS or the Pravaek V2 river sensors.
// A sensor can sit on another water body, so the page always names it.
const WATER_TEMP_KM = 8;
const toF = (v, unit) => (/(deg ?c|°c|^c$|celsius)/i.test(String(unit || '').trim()) ? v * 9 / 5 + 32 : v);

function waterTemperature(lat, lng, usgsSites) {
  const found = [];
  for (const s of usgsSites || []) {
    const r = s.readings.find((x) => x.code === '00010' && x.value !== null && x.value !== '');
    const v = Number(r?.value);
    if (r && Number.isFinite(v) && s.km <= WATER_TEMP_KM) found.push({ f: toF(v, r.unit), site: s.name || s.id, by: 'USGS', time: r.time, km: s.km });
  }
  for (const m of store.evidence?.measurements || []) {
    if (!/water temperature|^temperature$/i.test(m.parameter) || !(Date.now() - Date.parse(m.observed_utc) <= 24 * 3600e3)) continue;
    const st = stationById(m.station_id);
    const la = m.latitude ?? st?.latitude;
    const lo = m.longitude ?? st?.longitude;
    const v = Number(m.value);
    if (la == null || lo == null || !Number.isFinite(v)) continue;
    const km = haversineKm(lat, lng, la, lo);
    if (km <= WATER_TEMP_KM) found.push({ f: toF(v, m.unit), site: m.station || st?.name, by: st?.organization || 'a public sensor feed', time: m.observed_utc, km });
  }
  return found.sort((a, b) => a.km - b.km)[0] || null;
}

export async function computeConditions(lat, lng, { clubId } = {}) {
  const [fc, alerts, gauges, sensors] = await Promise.allSettled([forecastAt(lat, lng), alertsAt(lat, lng), nearestGauge(lat, lng), usgsNear(lat, lng)]);
  if (fc.status !== 'fulfilled') return null;
  await store.evidenceReady;
  const gauge = gauges.status === 'fulfilled' ? gauges.value.find((g) => g.km <= 10) || null : null;
  const water = waterTemperature(lat, lng, sensors.status === 'fulfilled' ? sensors.value : []);
  const flag = clubId ? flagFor(clubId) : null;
  const status = clubId ? statusOf(clubId) : null;
  const week = describeWeek(fc.value, { alerts: alerts.status === 'fulfilled' ? alerts.value : [] });
  return { week, fc: fc.value, water, gauge, flag, status, alertsChecked: alerts.status === 'fulfilled', lat, lng };
}

// One short line for lists (saved clubs): today's wind and rain, nothing more.
export function conditionsLine(o) {
  const d = o?.week?.[0];
  if (!d) return 'Forecast unavailable';
  if (d.state === 'over') {
    const next = o.week[1];
    return next?.state === 'ok' ? `Tomorrow: wind ${windRange(next.facts)}${next.facts.dir ? ` ${next.facts.dir}` : ''}, rain ${next.facts.rain.toFixed(2)} in` : 'Daylight is over';
  }
  if (d.state !== 'ok') return 'Forecast unavailable';
  return `Today: wind ${windRange(d.facts)}${d.facts.dir ? ` ${d.facts.dir}` : ''}, rain ${d.facts.rain.toFixed(2)} in`;
}

function hourTable(d, offset) {
  return `<details class="mt"><summary>Hour by hour</summary>
    <table class="rain-table hour-table"><thead><tr><th scope="col">Hour</th><th scope="col">Wind</th><th scope="col">Gust</th><th scope="col">From</th><th scope="col">Rain</th><th scope="col">Air</th></tr></thead><tbody>
    ${d.facts.hours.map((h) => `<tr><th scope="row">${esc(fmtHour(h.t, offset))}</th><td>${r0(h.wind)} mph</td><td>${r0(h.gust)}</td><td>${esc(compass(h.dir) || '–')}</td><td>${(h.precip || 0).toFixed(2)} in</td><td>${Number.isFinite(h.temp) ? `${r0(h.temp)}°F` : '–'}</td></tr>`).join('')}
    </tbody></table></details>`;
}

function renderConditionsBody(el, o, selected) {
  const d = o.week[selected];
  const off = o.fc.offset;
  const clock = (ms) => new Date(ms + off).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
  const when = d.state === 'ok' ? `${d.isToday ? 'Rest of today’s daylight' : 'Daylight'}: ${d.isToday ? fmtHour(d.facts.from, off) : clock(d.facts.sunrise)} to sunset at ${clock(d.facts.sunset)}` : '';
  const f = d.facts;
  const rain72 = o.fc.past72;
  let body;
  if (d.state === 'over') body = '<p class="note">Daylight is over for today. Pick a day below.</p>';
  else if (d.state !== 'ok') body = '<p class="note">Not enough forecast data for this day.</p>';
  else {
    const lines = [];
    for (const a of d.alerts) lines.push(`National Weather Service: ${esc(a.event)}${a.ends ? `, until ${esc(fmtWhen(a.ends))}` : ''}.`);
    for (const n of d.notes) lines.push(`${esc(n.text)} <span class="muted">(Open-Meteo)</span>`);
    if (d.isToday && o.flag) lines.push(`Posted flag for this club: “${esc(o.flag.label)}” (${esc(o.status?.setBy || 'agency')}).`);
    if (d.isToday && rain72.known && rain72.total >= RAIN_AFTER_IN) lines.push(`${rain72.total.toFixed(2)} in of rain in the last 72 hours. Some health departments, such as the City of Long Beach, advise staying out of the water for 72 hours after ${RAIN_AFTER_IN} in or more.`);
    if (d.isToday && !o.alertsChecked) lines.push('National Weather Service alerts couldn’t be checked. Look at weather.gov before you launch.');
    body = `
      <p class="cond-when">${esc(when)}</p>
      <div class="stats">
        <div class="stat"><b>${esc(windRange(f))}</b><span>Wind${f.dir ? `, mostly from the ${esc(f.dir)}` : ', direction varies'}</span></div>
        <div class="stat"><b>${r0(f.gustMax)} mph</b><span>Strongest gust</span></div>
        <div class="stat"><b>${f.rain.toFixed(2)} in</b><span>Rain in these hours</span></div>
        <div class="stat"><b>${f.tempMin != null ? (r0(f.tempMin) === r0(f.tempMax) ? `${r0(f.tempMax)}°F` : `${r0(f.tempMin)}–${r0(f.tempMax)}°F`) : 'No data'}</b><span>Air temperature</span></div>
        ${d.isToday ? `<div class="stat"><b>${o.water ? `${r0(o.water.f)}°F` : 'No sensor'}</b><span>${o.water ? `Water, ${esc(o.water.site)}, ${esc(fmtMiles(o.water.km))} away, ${esc(fmtAge(o.water.time))}` : 'Water temperature, none within 5 miles'}</span></div>` : ''}
        ${d.isToday && o.gauge ? `<div class="stat"><b>${esc(FLOOD[normalizeFlood(o.gauge.status)].label)}</b><span>River at ${esc(o.gauge.location)} (NOAA)</span></div>` : ''}
      </div>
      ${lines.length ? `<ul class="cond-notes">${lines.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}
      ${hourTable(d, off)}`;
  }
  el.innerHTML = `
    <h4 class="cond-day">${esc(dayName(d, true))}</h4>
    ${body}
    <div class="week" role="group" aria-label="Wind and rain for seven days">
      ${o.week.map((x, i) => `<button class="wday" type="button" data-i="${i}" aria-pressed="${i === selected}" aria-label="${esc(x.state === 'ok' ? `${dayName(x, true)}: wind up to ${r0(x.facts.windMax)} mph${x.facts.dir ? ` from the ${x.facts.dir}` : ''}, ${x.facts.rain.toFixed(2)} inches of rain` : `${dayName(x, true)}: no data`)}">
        <span class="wd-name">${esc(dayName(x))}</span>
        <span class="wd-wind">${x.state === 'ok' ? r0(x.facts.windMax) : '–'}</span><span class="wd-unit">mph${x.state === 'ok' && x.facts.dir ? ` ${esc(x.facts.dir)}` : ''}</span>
        <span class="wd-rain">${x.state === 'ok' ? `${x.facts.rain.toFixed(2)}″` : ''}</span>${x.state === 'ok' && x.notes.some((n) => n.key === 'thunder') ? '<span class="wd-flag">Storms</span>' : ''}</button>`).join('')}
    </div>
    <p class="fine mt">Forecast: ${link('https://open-meteo.com/', 'Open-Meteo')} (its best-match model for this spot), checked ${esc(fmtWhen(o.fc.checkedAt))}${o.fc.saved ? ', saved copy' : ''}. Alerts: National Weather Service${o.alertsChecked ? '' : ' (couldn’t be checked)'}. River: ${o.gauge ? `NOAA gauge at ${esc(o.gauge.location)}` : 'no NOAA gauge within about 6 miles'}. Water temperature: ${o.water ? esc(o.water.by) : 'none nearby'}.</p>
    <div class="row mt elsewhere"><span class="small">Check it in your own app:</span>${elsewhere(o.lat, o.lng).map((x) => ext(x.url, x.label)).join('')}</div>
    <p class="disclaimer">These are public figures from the sources named here, not a call on whether to row. Your club’s rules, your coach and what you see at the water come first.</p>`;
  el.querySelectorAll('.wday').forEach((b) => b.addEventListener('click', () => renderConditionsBody(el, o, Number(b.dataset.i))));
}

async function renderConditions(el, lat, lng, opts = {}) {
  if (!el) return;
  el.innerHTML = '<p class="note">Loading the forecast, alerts and river gauge…</p>';
  const o = await computeConditions(lat, lng, opts).catch(() => null);
  if (!o || !o.week.length) {
    el.innerHTML = `<p class="note">The forecast didn’t load. Check your connection, and the sky, before you launch.</p><div class="row mt elsewhere">${elsewhere(lat, lng).map((x) => ext(x.url, x.label)).join('')}</div>`;
    return;
  }
  renderConditionsBody(el, o, 0);
}

const conditionsSection = (title = 'Today’s conditions') => (conditionsOn() ? `<div class="section"><h3>${title}</h3><div data-s="conditions"></div></div>` : '');

// ---- shell
function open(html, { lat, lng } = {}) {
  const el = $('detail');
  el.innerHTML = html;
  delete el.dataset.club;
  el.hidden = false;
  el.scrollTop = 0;
  $('panel-body').inert = true;
  showWatershed(null);
  setPick(lat ?? null, lng ?? null);
  el.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { location.hash = b.dataset.go; }));
  el.querySelector('[data-back]')?.addEventListener('click', () => {
    if (history.length > 1 && sessionStorage.getItem('r4hw.inapp')) history.back();
    else location.hash = '#/map';
  });
  return el;
}

const OSM_CREDIT = '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';

const backBtn = `<button class="back" type="button" data-back>${ico('back')} Back</button>`;

function bindShare(el, title) {
  el.querySelector('[data-share]')?.addEventListener('click', async (ev) => {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        ev.currentTarget.textContent = 'Link copied';
      }
    } catch { /* the viewer closed the share sheet */ }
  });
}

// Weather is folded away by default: the client gets weather from apps she already trusts, and comes here for
// water quality. The fold opens by itself when the National Weather Service has an alert out (renderAlerts).
const weatherDetails = (title = 'Weather and river details', open = false) => `<details class="section fold"${open ? ' open' : ''}><summary>${title}</summary>
  <div class="sub-section"><h4>Rain and wind</h4><div data-s="weather"></div></div>
  <div class="sub-section"><h4>Weather alerts</h4><div data-s="alerts"></div></div>
  <div class="sub-section"><h4>River and flood gauges</h4><div data-s="river"></div></div></details>`;
const airSection = '<div class="section"><h3>Air quality</h3><div data-s="aqi"></div></div>';
const evidenceSection = (title = 'Water samples and sensors nearby') => `<div class="section"><h3>${title}</h3><div data-s="evidence"></div></div>`;

function fillPoint(el, lat, lng, opts = {}) {
  renderWeather(el.querySelector('[data-s="weather"]'), lat, lng, opts);
  renderAlerts(el.querySelector('[data-s="alerts"]'), lat, lng);
  renderAirQuality(el.querySelector('[data-s="aqi"]'), lat, lng);
  renderRiver(el.querySelector('[data-s="river"]'), lat, lng);
  const ev = el.querySelector('[data-s="evidence"]');
  if (ev) renderEvidence(ev, lat, lng, opts.place);
  const cond = el.querySelector('[data-s="conditions"]');
  if (cond) renderConditions(cond, lat, lng, { clubId: opts.clubId });
}

const directions = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

// Clubs near a regatta course, nearest first: who rows this water, and where a visiting crew might ask.
function clubsNearSection(lat, lng, maxKm = 40) {
  const rows = store.clubs.map((c) => ({ c, km: haversineKm(lat, lng, c.lat, c.lng) })).filter((x) => x.km <= maxKm).sort((a, b) => a.km - b.km).slice(0, 5);
  return `<div class="section"><h3>Clubs near this course</h3>${rows.length ? rows.map(({ c, km }) => `<a class="card-btn" href="#/club/${encodeURIComponent(c.id)}"><span class="card-main"><span class="card-title">${esc(c.name)}</span><div class="card-sub">${esc(fmtMiles(km))} away${c.location_quality === 'directory' ? ' · directory pin' : ''}</div>${statusTag(c.id)}</span></a>`).join('') : '<p class="note">No club in the directory within 25 miles.</p>'}</div>`;
}

const DISCLAIMER = '<p class="disclaimer section">Public data, shown as each source publishes it. Not a safety rating and not a call on whether to row.</p>';

// ---- club
export function showClub(id) {
  const c = store.clubById.get(id);
  if (!c) return false;
  const nearby = store.regattas
    .filter((e) => ['upcoming', 'now'].includes(regattaPhase(e)))
    .map((e) => { const v = store.venueById.get(e.venue_id); return { e, km: v ? haversineKm(c.lat, c.lng, v.lat, v.lng) : Infinity }; })
    .filter((x) => x.km <= 160)
    .sort((a, b) => a.e.start_date.localeCompare(b.e.start_date))
    .slice(0, 4);
  const saved = isSaved(id);
  const where = [c.water_body, c.state].filter(Boolean).join(' · ') || 'State not recorded';
  const el = open(`${backBtn}
    <h2>${esc(c.name)}</h2>
    <p class="detail-sub">${esc(where)}</p>
    <p class="note" style="margin-top:6px">${esc(c.location_type)}.${c.location_quality === 'directory' ? ' It may be an office or campus, not the launch.' : ''}${c.flags?.includes('shared_pin') ? ' Another club shares this exact pin.' : ''}</p>
    <div class="actions">
      <button class="pill small" type="button" data-save>${ico(saved ? 'star-on' : 'star')} ${saved ? 'My club' : 'Save as my club'}</button>
      <a class="pill ghost small" href="${directions(c.lat, c.lng)}" target="_blank" rel="noopener">${ico('route')} Directions</a>
      <button class="pill ghost small" type="button" data-share>${ico('share')} Share</button>
    </div>
    <div data-s="r4hw" hidden></div>
    <div class="section"><h3>Water quality</h3><div data-s="status"><p class="note">Checking for a water-quality flag or reading…</p></div></div>
    ${evidenceSection()}
    <div class="section" hidden><h3>Tests reported by the club</h3><div data-s="reports"></div></div>
    <div class="section"><h3>Sewer overflow reports</h3><div data-s="overflows"></div></div>
    ${conditionsSection()}
    ${c.tide ? '<div class="section"><h3>Predicted tides</h3><div data-s="tides"></div></div>' : ''}
    ${airSection}
    ${weatherDetails()}
    <details class="section fold"><summary>Sources checked for this club</summary><div data-s="connections"></div></details>
    <div class="section"><h3>Your watershed</h3><div data-s="shed"></div></div>
    <div class="section"><h3>Regattas within 100 miles</h3>${nearby.length ? nearby.map((x) => eventRow(x.e)).join('') : '<p class="note">No upcoming dates published nearby yet.</p>'}</div>
    ${conditionsOn() ? '' : DISCLAIMER}
    <p class="fine">Club record from ${link(c.source, /usrowing/.test(c.source || '') ? 'USRowing Find a Club' : 'the club’s listing')}. Each flag and reading above names its own source. Club level is assumed from the club name. State and watershed from USGS and Census outlines${c.state ? '' : ' (not yet worked out for this club)'}.</p>`, { lat: c.lat, lng: c.lng });
  el.querySelector('[data-save]').addEventListener('click', (ev) => {
    const on = toggleSaved(id);
    ev.currentTarget.innerHTML = `${ico(on ? 'star-on' : 'star')} ${on ? 'My club' : 'Save as my club'}`;
    window.dispatchEvent(new CustomEvent('r4hw:saved'));
  });
  bindShare(el, c.name);
  fillPoint(el, c.lat, c.lng, { clubId: c.id, place: c.name });
  renderStatus(el.querySelector('[data-s="status"]'), c);
  renderConnections(el.querySelector('[data-s="connections"]'), c);
  if (c.tide) renderTides(el.querySelector('[data-s="tides"]'), c);
  renderOverflows(el.querySelector('[data-s="overflows"]'), c.lat, c.lng, c.id);
  renderClubReports(el.querySelector('[data-s="reports"]'), c);
  renderClubExtras(el.querySelector('[data-s="r4hw"]'), c);
  renderWatershed(el.querySelector('[data-s="shed"]'), c.lat, c.lng, c.huc8, c.watershed);
  el.dataset.club = c.id;
  return { lat: c.lat, lng: c.lng };
}


export function refreshOpenClub() {
  const el = $('detail');
  const c = !el.hidden && el.dataset.club ? store.clubById.get(el.dataset.club) : null;
  if (!c) return;
  renderStatus(el.querySelector('[data-s="status"]'), c);
  renderConnections(el.querySelector('[data-s="connections"]'), c);
}

// ---- venue
export function showVenue(id) {
  const v = store.venueById.get(id);
  if (!v) return false;
  if (!v.mapped) return showUnmappedVenue(v);
  const { events, upcoming } = venueSummary(v);
  const past = events.filter((e) => !upcoming.includes(e)).sort((a, b) => b.start_date.localeCompare(a.start_date));
  const el = open(`${backBtn}
    <h2>${esc(v.name)}</h2>
    <p class="detail-sub">${esc(v.city)}, ${esc(v.state)}${v.water && v.water !== v.name ? ` · ${esc(v.water)}` : ''}</p>
    <p class="note" style="margin-top:6px">${esc(waterBasisLabel(v))}</p>
    ${evidenceSection('Water quality near the course')}
    <div class="section"><h3>Upcoming here</h3>${upcoming.length ? upcoming.map((e) => eventRow(e, false)).join('') : '<p class="note">No upcoming date published yet.</p>'}</div>
    ${past.length ? `<details class="section"><summary>${past.length} past ${past.length === 1 ? 'event' : 'events'} since January 2026</summary>${past.map((e) => eventRow(e, false)).join('')}</details>` : ''}
    ${conditionsSection()}
    ${airSection}
    ${clubsNearSection(v.lat, v.lng)}
    ${weatherDetails()}
    <div class="section"><h3>Watershed</h3><div data-s="shed"></div></div>
    ${conditionsOn() ? '' : DISCLAIMER}
    <p class="fine">${v.coord_basis ? `Pin from ${esc(v.coord_basis)}${v.coord_label ? `, labeled “${esc(v.coord_label)}”` : ''}${/^openstreetmap/i.test(v.coord_basis) ? `, ${OSM_CREDIT}` : ''}.` : 'Pin from the organizer’s listing.'} Status: ${esc(v.verification_status)}.</p>`, { lat: v.lat, lng: v.lng });
  fillPoint(el, v.lat, v.lng, { place: v.name });
  renderWatershed(el.querySelector('[data-s="shed"]'), v.lat, v.lng, v.huc8, v.watershed);
  return { lat: v.lat, lng: v.lng };
}


function showUnmappedVenue(v) {
  const { events } = venueSummary(v);
  open(`${backBtn}
    <h2>${esc(v.name)}</h2>
    <p class="detail-sub">${esc([v.city, v.state].filter(Boolean).join(', '))}</p>
    <div class="band-soft mt"><p><b>No map point yet.</b></p><p class="note mt">${esc(v.verification_status)}. Weather, water and watershed sections need the exact course, so they are left out rather than guessed.</p></div>
    <div class="section"><h3>Events listed here</h3>${events.map((e) => eventRow(e, false)).join('') || '<p class="note">None.</p>'}</div>`);
  return { lat: null, lng: null };
}

// ---- regatta
const TYPE_LABEL = { head_race: 'Head race', sprint: 'Sprint', coastal: 'Coastal / beach sprint', regatta: 'Regatta' };

export function showRegatta(id) {
  const e = store.regattaById.get(id);
  if (!e) return false;
  const v = store.venueById.get(e.venue_id);
  if (!v) return false;
  const phase = regattaPhase(e);
  const d = daysUntil(e.start_date);
  const countdown = phase === 'cancelled' ? 'Canceled, according to the calendar.' : phase === 'past' ? 'This edition has finished.' : phase === 'now' ? 'Racing now.' : d === 1 ? 'Starts tomorrow.' : `Starts in ${d} days.`;
  const missing = '<dd class="missing">Not in our sources yet</dd>';
  const others = (store.eventsByVenue.get(e.venue_id) || []).filter((x) => x.id !== e.id && ['upcoming', 'now'].includes(regattaPhase(x))).slice(0, 3);
  const el = open(`${backBtn}
    <h2>${esc(e.name)}</h2>
    <p class="detail-sub"><b>${esc(fmtDateRange(e.start_date, e.end_date))}</b> · ${esc(countdown)}</p>
    ${e.notes ? `<div class="alert minor">${esc(e.notes)}</div>` : ''}
    <div class="actions">
      ${phase === 'upcoming' || phase === 'now' ? `<button class="pill small" type="button" data-ics>${ico('cal')} Add to calendar</button>` : ''}
      ${ext(e.public_url, 'Event site')}
      ${v.mapped ? `<a class="pill ghost small" href="${directions(v.lat, v.lng)}" target="_blank" rel="noopener">${ico('route')} Directions</a>` : ''}
      <button class="pill ghost small" type="button" data-share>${ico('share')} Share</button>
    </div>
    <div class="section"><h3>Regatta facts</h3><dl class="facts">
      <dt>Type</dt><dd>${esc(TYPE_LABEL[e.event_type] || 'Regatta')}${e.championship ? ', championship' : ''}</dd>
      <dt>Water</dt>${v.mapped ? `<dd><a href="#/venue/${encodeURIComponent(v.id)}">${esc(v.water || v.name)}</a></dd>` : '<dd class="missing">Not named by the organizer</dd>'}
      <dt>Where</dt><dd>${esc([v.city, v.state].filter(Boolean).join(', '))}${v.mapped ? '' : ' (exact course not published)'}</dd>
      <dt>Crews</dt>${e.categories.length ? `<dd>${esc(e.categories.join(', '))}</dd>` : missing}
      <dt>Course</dt>${e.course ? `<dd>${esc(e.course)}</dd>` : missing}
      <dt>Host</dt>${e.host ? `<dd>${esc(e.host)}</dd>` : missing}
      <dt>Entry deadline</dt>${e.entry_deadline ? `<dd>${esc(fmtDateRange(e.entry_deadline, e.entry_deadline))}</dd>` : missing}
      <dt>Sanction</dt><dd${e.sanction_level === 'unknown' ? ' class="missing"' : ''}>${e.sanction_level === 'unknown' ? 'Not checked' : esc(e.sanction_level)}</dd>
      <dt>Participants</dt>${missing}
      <dt>Scorecard</dt><dd class="missing">Not yet assessed</dd>
    </dl></div>
    ${v.mapped ? `${evidenceSection('Water quality near the course')}
    ${phase === 'upcoming' || phase === 'now' ? conditionsSection('Conditions at the course') : ''}
    ${airSection}
    ${clubsNearSection(v.lat, v.lng)}
    ${weatherDetails('Weather, race-day rain and river', true)}
    <div class="section"><h3>Watershed</h3><div data-s="shed"></div></div>` : '<div class="band-soft section"><p class="note">The organizer names only the city, so there is no map point. Water and weather sections need the exact course.</p></div>'}
    ${others.length ? `<div class="section"><h3>Also at this venue</h3>${others.map((x) => eventRow(x, false)).join('')}</div>` : ''}
    ${conditionsOn() && v.mapped && (phase === 'upcoming' || phase === 'now') ? '' : DISCLAIMER}
    <p class="fine">Source: ${link(e.source_url || e.public_url, e.data_source)}. Status: ${esc(e.verification_status)}. ${v.mapped ? esc(waterBasisLabel(v)) : ''} Please confirm dates with the host before you travel.</p>`, { lat: v.lat, lng: v.lng });
  el.querySelector('[data-ics]')?.addEventListener('click', () => {
    const blob = new Blob([icsFor(e, v)], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${e.id}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  bindShare(el, e.name);
  if (!v.mapped) return { lat: null, lng: null };
  const eventDays = phase === 'upcoming' || phase === 'now' ? { eventStart: e.start_date, eventEnd: e.end_date } : {};
  fillPoint(el, v.lat, v.lng, { ...eventDays, place: e.name });
  renderWatershed(el.querySelector('[data-s="shed"]'), v.lat, v.lng, v.huc8, v.watershed);
  return { lat: v.lat, lng: v.lng };
}

// ---- water-evidence station, in the Reservoir Center's layout
const MEAS_ICON = { unusual: 'q', context: 'check', unknown: 'x' };

function measurementLine(m) {
  const tone = measurementTone(m);
  const value = m.value === null || m.value === undefined || m.value === '' ? 'No value' : `${/^[<>=~]+$/.test(m.qualifier || '') ? m.qualifier : ''}${fmtValue(m.value)} ${m.unit || ''}`.trim();
  return `<div class="meas"><span class="meas-ico" style="background:${TONES[tone].color}"><svg aria-hidden="true"><use href="#i-${MEAS_ICON[tone]}"/></svg></span><span>${esc(m.parameter)}: <b>${esc(value)}</b></span></div>`;
}

export function showStation(id) {
  const s = stationById(id);
  if (!s) return false;
  const sig = stationSignal(s);
  const ms = measurementsFor(id);
  const groups = { unusual: [], context: [], unknown: [] };
  for (const m of ms) groups[measurementTone(m)].push(m);
  const air = s.weather?.tempF;
  const water = ms.find((m) => /water temperature|^temperature$/i.test(m.parameter));
  const el = open(`${backBtn}
    <h2>${esc(s.name)}</h2>
    <p class="detail-sub">${water ? `Water: <b>${esc(fmtValue(water.value))} ${esc(water.unit)}</b>` : ''}${air != null ? ` · Air: <b>${Math.round(air)}°F</b>` : ''}</p>
    <div class="band club-status mt"><img class="signal-ico" alt="" src="${iconURL.drop(sig.tone)}"><div><b>${esc(sig.label)}</b><p class="small" style="margin-top:4px">${s.observed_at ? `Reading ${esc(fmtWhen(s.observed_at))} (${esc(fmtAge(s.observed_at))}).` : 'No reading time reported.'} ${sig.kind === 'sensor' ? 'Sensor conditions only. This is not a recreation assessment.' : ''}</p></div></div>
    ${ms.length ? `<div class="section"><h3>Readings</h3>
      ${groups.unusual.length ? `<div class="meas-group"><h4>Outside the source’s range or quality check</h4>${groups.unusual.map(measurementLine).join('')}</div>` : ''}
      ${groups.context.length ? `<div class="meas-group"><h4>Within range or no range published</h4>${groups.context.map(measurementLine).join('')}</div>` : ''}
      ${groups.unknown.length ? `<div class="meas-group"><h4>Offline or old</h4>${groups.unknown.map(measurementLine).join('')}</div>` : ''}
      <p class="fine mt">Last checked ${esc(fmtWhen(s.retrieved_utc))}. Checking often does not mean the source samples that often.</p></div>` : ''}
    ${s.notes ? `<p class="note section">${esc(s.notes)}</p>` : ''}
    ${s.location_basis ? `<p class="note">${esc(s.location_basis)}</p>` : ''}
    <div class="actions">${ext(s.source, 'Open the source')}</div>
    ${airSection}
    ${weatherDetails()}`, { lat: s.latitude, lng: s.longitude });
  fillPoint(el, s.latitude, s.longitude);
  return { lat: s.latitude, lng: s.longitude };
}

// ---- gauges and local reports open straight from the map
export function showGauge(p, coords) {
  const km = 0;
  const el = open(`${backBtn}<h2>${esc(p.location)}</h2><p class="detail-sub">${esc(p.waterbody || '')}${p.state ? `, ${esc(p.state)}` : ''}</p>
    <div class="section">${floodLine({ ...p, km })}</div>
    <div class="section"><h3>Rain and wind</h3><div data-s="weather"></div></div>
    <div class="section"><h3>Weather alerts</h3><div data-s="alerts"></div></div>
    ${airSection}`, { lat: coords[1], lng: coords[0] });
  renderWeather(el.querySelector('[data-s="weather"]'), coords[1], coords[0]);
  renderAlerts(el.querySelector('[data-s="alerts"]'), coords[1], coords[0]);
  renderAirQuality(el.querySelector('[data-s="aqi"]'), coords[1], coords[0]);
}

export function showReport(p, coords) {
  const isBloom = p.kind === 'blooms';
  const isPlant = p.kind === 'wastewater';
  open(`${backBtn}<h2>${esc(p.name)}</h2>
    <p class="detail-sub">${isBloom ? 'Reported algal bloom' : isPlant ? 'Wastewater treatment plant location' : 'Sewer outfall location'}</p>
    <div class="band mt"><p>${esc(p.description || '')}</p>${p.date ? `<p class="small" style="margin-top:6px">Report date: ${esc(new Date(Number(p.date)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }))}</p>` : ''}</div>
    <div class="actions">${ext(p.source, 'Open the source')}</div>
    <p class="fine section">${isBloom ? 'Reports can be weeks old. Check the state’s current advisory before relying on this.' : isPlant ? 'EPA sewershed data. A plant location does not mean an overflow, or an upstream connection to your dock.' : 'A location on file does not mean an overflow is happening, or that it reaches your dock.'}</p>`, { lat: coords[1], lng: coords[0] });
}

// ---- any spot on the map
export function showSpot(lat, lng) {
  const el = open(`${backBtn}
    <h2>This spot</h2>
    <p class="note" style="margin-top:6px">${lat.toFixed(3)}, ${lng.toFixed(3)}</p>
    ${evidenceSection()}
    <div class="section"><h3>Impaired-water listings within a mile</h3><div data-s="impaired"></div></div>
    ${conditionsSection()}
    ${airSection}
    ${weatherDetails()}
    <div class="section"><h3>Watershed</h3><div data-s="shed"></div></div>
    ${conditionsOn() ? '' : DISCLAIMER}`, { lat, lng });
  fillPoint(el, lat, lng);
  renderWatershed(el.querySelector('[data-s="shed"]'), lat, lng);
  const imp = el.querySelector('[data-s="impaired"]');
  imp.innerHTML = '<p class="note">Checking the EPA listing…</p>';
  impairedNear(lat, lng).then((rows) => {
    imp.innerHTML = rows.length ? rows.map((a) => `<div class="signal"><div><div class="signal-name">${link(a.waterbodyreportlink, a.assessmentunitname)}</div><div class="signal-sub">Recreation use: ${esc(a.recreation_use || 'not assessed')}. ${a.pathogens === 'Cause' ? 'Pathogens listed as a cause. ' : ''}${esc(a.reportingcycle || '')} report, ${esc(a.state || '')}.</div></div></div>`).join('') + '<p class="fine mt">A regulatory listing, not today’s conditions. Source: US EPA ATTAINS.</p>' : '<p class="note">No impaired-water listing within about a mile. EPA hasn’t assessed every water.</p>';
  }).catch(() => { imp.innerHTML = '<p class="note">The EPA listing didn’t respond.</p>'; });
}


export function closeDetail() {
  const el = $('detail');
  el.hidden = true;
  el.innerHTML = '';
  delete el.dataset.club;
  $('panel-body').inert = false;
  setPick(null);
  showWatershed(null);
}

export { PRAVAEK_SITE };
