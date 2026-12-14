// Pure helpers. No DOM and no network, so the rules here can be tested on their own.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// R4HW's report form, pre-filled for one club. The job only keeps docs.google.com/forms links with CLUBID in them.
export function reportFormLink(template, club) {
  if (!template || !club?.id) return null;
  const link = template.replaceAll('CLUBID', encodeURIComponent(club.id)).replaceAll('CLUBNAME', encodeURIComponent(club.name || ''));
  return safeUrl(link) && /^https:\/\/docs\.google\.com\/forms\//.test(link) ? link : null;
}

export const HOUR = 3600e3;
export const DAY = 24 * HOUR;

export function safeUrl(u) {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

export const km2mi = (km) => km * 0.621371;

export function fmtMiles(km) {
  const mi = km2mi(km);
  return mi < 10 ? `${mi.toFixed(1)} mi` : `${Math.round(mi)} mi`;
}

// Dates in the regatta data are plain calendar days; parse them as local days so they never shift a day.
export function localDay(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isoDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fmtDateRange(start, end) {
  const a = localDay(start);
  const b = localDay(end || start);
  const month = (d) => d.toLocaleDateString('en-US', { month: 'short' });
  if (start === (end || start)) return `${month(a)} ${a.getDate()}, ${a.getFullYear()}`;
  if (a.getMonth() === b.getMonth()) return `${month(a)} ${a.getDate()}–${b.getDate()}, ${b.getFullYear()}`;
  return `${month(a)} ${a.getDate()} – ${month(b)} ${b.getDate()}, ${b.getFullYear()}`;
}

export function daysUntil(iso, today = isoDay()) {
  return Math.round((localDay(iso) - localDay(today)) / DAY);
}

export function fmtWhen(t) {
  if (!t) return 'time not reported';
  // A plain calendar day, as Cambridge publishes its overflow reports ("2026-11-26"), has no time. new Date() would
  // read it as midnight UTC, which is the evening before in U.S. time zones, so show the day alone.
  if (typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t)) {
    const day = localDay(t);
    return isoDay(day) === t ? day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'time not reported';
  }
  const d = new Date(t);
  if (Number.isNaN(+d)) return 'time not reported';
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function fmtAge(t, now = Date.now()) {
  if (!t) return 'no time reported';
  const ms = now - Date.parse(t);
  if (!Number.isFinite(ms)) return 'no time reported';
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / 60000))} min ago`;
  if (ms < 2 * DAY) return `${Math.round(ms / HOUR)} h ago`;
  return `${Math.round(ms / DAY)} days ago`;
}

// Where an event sits relative to today. Status text comes from the calendar, never from a guess.
export function regattaPhase(e, today = isoDay()) {
  if (e.status === 'cancelled') return 'cancelled';
  if (e.end_date < today) return 'past';
  if (e.start_date <= today) return 'now';
  return 'upcoming';
}

// One tone for a water-evidence station, following the team's signal ladder.
// Grey is never green: a stale or missing reading always falls to "unknown", with the last time shown.
// Sensors never get a safety colour: they read as in-range (blue) or outside range (purple).
export const ADVISORY_MAX_AGE = 28 * HOUR;
export const SENSOR_MAX_AGE = 6 * HOUR;

export function stationSignal(s, now = Date.now()) {
  const rating = s.original_rating || '';
  const age = s.observed_at ? now - Date.parse(s.observed_at) : Infinity;
  const isSensor = /source range|sensor/i.test(`${rating} ${s.notes || ''}`) || s.color === 'blue';
  if (isSensor) {
    if (!(age <= SENSOR_MAX_AGE)) return { tone: 'unknown', kind: 'sensor', label: 'Sensor offline or reading is old' };
    if (/outside/i.test(rating)) return { tone: 'unusual', kind: 'sensor', label: 'Outside the source’s range' };
    if (/within/i.test(rating)) return { tone: 'context', kind: 'sensor', label: 'Within the source’s range' };
    return { tone: 'context', kind: 'sensor', label: 'Sensor reading, no range applied' };
  }
  if (!(age <= ADVISORY_MAX_AGE)) return { tone: 'unknown', kind: 'advisory', label: 'No current status' };
  // An agency's posted rating is shown in its own words, without a safety colour (flag colours removed, Dec 2026).
  if (['green', 'amber', 'yellow', 'red'].includes(s.color)) return { tone: 'context', kind: 'advisory', label: rating ? `Source’s rating: ${rating}` : 'Rating posted by the source' };
  return { tone: 'unknown', kind: 'advisory', label: /older|unavailable/i.test(rating) || !rating ? 'No current status' : rating };
}

// Numbers read better rounded; the source link keeps the full value.
export function fmtValue(v) {
  const n = Number(v);
  return v === '' || v === null || !Number.isFinite(n) ? String(v ?? '') : n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

// Tone for one measurement when a parameter chip is active.
export function measurementTone(m, now = Date.now()) {
  const age = m.observed_utc ? now - Date.parse(m.observed_utc) : Infinity;
  if (!(age <= SENSOR_MAX_AGE)) return 'unknown';
  if (m.dashboard_class === 'fail' || m.dashboard_class === 'suspect') return 'unusual';
  if (m.dashboard_class === 'good' || m.dashboard_class === 'context') return 'context';
  return 'unknown';
}

// A lab sample is a dated record: recent ones read as context, older ones as history.
export const LAB_RECENT_DAYS = 7;

export function labTone(lab, now = Date.now()) {
  if (!lab.date) return 'unknown';
  return now - Date.parse(lab.date) <= LAB_RECENT_DAYS * DAY ? 'context' : 'historic';
}

// Rain totals from Open-Meteo hourly data. Missing hours stay missing: they are not counted as dry.
export function rainWindow(hours, fromMs, toMs) {
  let total = 0;
  let known = 0;
  let expected = 0;
  for (let i = 0; i < hours.time.length; i++) {
    const t = Date.parse(hours.time[i]);
    if (t < fromMs || t >= toMs) continue;
    expected++;
    const v = hours.precipitation[i];
    if (v === null || v === undefined) continue;
    total += v;
    known++;
  }
  return { total, known, expected, complete: expected > 0 && known === expected };
}

export function rainByDay(hours, nowMs) {
  const days = new Map();
  for (let i = 0; i < hours.time.length; i++) {
    const day = hours.time[i].slice(0, 10);
    if (!days.has(day)) days.set(day, { day, total: 0, known: 0, expected: 0, startsMs: Date.parse(hours.time[i]) });
    const d = days.get(day);
    d.expected++;
    const v = hours.precipitation[i];
    if (v !== null && v !== undefined) {
      d.total += v;
      d.known++;
    }
  }
  const out = [...days.values()];
  for (const d of out) d.kind = d.startsMs + DAY <= nowMs ? 'observed' : d.startsMs > nowMs ? 'forecast' : 'today';
  return out;
}

// NWS flood categories, ordered so a worse gauge can be drawn on top.
export const FLOOD_ORDER = ['no_flooding', 'action', 'minor', 'moderate', 'major'];

export function normalizeFlood(status) {
  const s = String(status || '').toLowerCase().replace(/\s+/g, '_');
  if (s === 'no_flooding' || s === 'not_defined' || s === 'low_threshold') return s === 'no_flooding' ? 'no_flooding' : 'unknown';
  return FLOOD_ORDER.includes(s) ? s : 'unknown';
}

// A calendar file for one regatta. All-day events: DTEND is the day after the last day (RFC 5545).
export function icsFor(e, venue, stamp = new Date()) {
  const compact = (iso) => iso.replaceAll('-', '');
  const end = localDay(e.end_date);
  end.setDate(end.getDate() + 1);
  const clean = (s) => String(s || '').replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Rowers for Healthy Watersheds//Rowing Water Map//EN',
    'BEGIN:VEVENT',
    `UID:${e.id}@rowersforwater.org`,
    `DTSTAMP:${stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`,
    `DTSTART;VALUE=DATE:${compact(e.start_date)}`,
    `DTEND;VALUE=DATE:${compact(isoDay(end))}`,
    `SUMMARY:${clean(e.name)}`,
    `LOCATION:${clean(venue ? `${venue.name}, ${venue.city}, ${venue.state}` : '')}`,
  ];
  if (e.public_url) lines.push(`URL:${e.public_url}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
}

// A mapped venue tells people how sure we are of the water, in plain words.
export function waterBasisLabel(v) {
  if (v.water_basis === 'stated') return 'The calendar names this water.';
  if (v.water_basis === 'usual') return 'The calendar names only the city. This is that city’s usual course, so please confirm with the host.';
  return 'The calendar names only the city, so this pin marks the city, not the course.';
}
