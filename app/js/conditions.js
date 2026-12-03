// Conditions for one day's daylight hours: wind and its direction, gusts, rain, air temperature, and what the
// forecast and the National Weather Service say about storms, fog or ice. It reports facts only. There are no
// levels, no colours and no thresholds applied to today, because the client asked us not to make the call:
// people read a green "good" and launch, and the call belongs to the club and the coach.
export const HOUR = 3600e3;

// WMO weather codes, as Open-Meteo reports them.
export const THUNDER = new Set([95, 96, 99]);
const HEAVY_RAIN = new Set([65, 82]);
const ICE = new Set([56, 57, 66, 67, 71, 73, 75, 77, 85, 86]);
const FOG = new Set([45, 48]);

const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

// Compass point a wind comes FROM, as weather services report it.
export function compass(deg) {
  if (!Number.isFinite(deg)) return null;
  return POINTS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

// Average direction, weighted by speed, so a calm hour barely counts. Null when there is nothing to average
// or the directions cancel out (wind swinging all the way round).
export function meanDirection(hours) {
  let x = 0; let y = 0; let w = 0;
  for (const h of hours) {
    if (!Number.isFinite(h.dir) || !Number.isFinite(h.wind)) continue;
    const r = (h.dir * Math.PI) / 180;
    x += Math.sin(r) * h.wind; y += Math.cos(r) * h.wind; w += h.wind;
  }
  if (!w || Math.hypot(x, y) / w < 0.3) return null;
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}

export function fmtHour(ms, offset) {
  const h = new Date(ms + offset).getUTCHours();
  if (h === 0) return '12 AM';
  if (h === 12) return '12 PM';
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

const overlaps = (a, from, to) => {
  const start = Date.parse(a.onset || a.effective || a.sent);
  const end = Date.parse(a.ends || a.expires);
  return (Number.isFinite(start) ? start < to : true) && (Number.isFinite(end) ? end > from : true);
};

// One day. `day` has date, sunrise and sunset; `hours` are hourly forecast rows with t in ms.
// state: 'ok' (facts below), 'over' (today's daylight has ended) or 'unknown' (no usable forecast).
export function describeDay(day, hours, ctx = {}) {
  const { now = Date.now(), offset = 0, alerts = [], isToday = false } = ctx;
  const base = { date: day.date, isToday, state: 'unknown', facts: null, notes: [], alerts: [] };
  if (!Number.isFinite(day.sunrise) || !Number.isFinite(day.sunset)) return base;
  if (isToday && now >= day.sunset) return { ...base, state: 'over' };
  const from = isToday ? Math.max(day.sunrise, Math.floor(now / HOUR) * HOUR) : day.sunrise;
  const rows = hours.filter((h) => h.t + HOUR > from && h.t < day.sunset && h.wind != null && h.gust != null);
  if (!rows.length) return base;

  const temps = rows.map((h) => h.temp).filter(Number.isFinite);
  const facts = {
    from, to: day.sunset, sunrise: day.sunrise, sunset: day.sunset,
    windMin: Math.min(...rows.map((h) => h.wind)), windMax: Math.max(...rows.map((h) => h.wind)),
    gustMax: Math.max(...rows.map((h) => h.gust)),
    dir: compass(meanDirection(rows)),
    rain: rows.reduce((s, h) => s + (h.precip || 0), 0),
    tempMin: temps.length ? Math.min(...temps) : null, tempMax: temps.length ? Math.max(...temps) : null,
    hours: rows,
  };

  // What the forecast itself says, in plain words, with the hours it applies to.
  const span = (set) => {
    const hit = rows.filter((h) => set.has(h.code));
    return hit.length ? `${fmtHour(hit[0].t, offset)}–${fmtHour(hit[hit.length - 1].t + HOUR, offset)}` : '';
  };
  const notes = [];
  if (span(THUNDER)) notes.push({ key: 'thunder', text: `Thunderstorms in the forecast, ${span(THUNDER)}.` });
  if (span(HEAVY_RAIN)) notes.push({ key: 'rain', text: `Heavy rain in the forecast, ${span(HEAVY_RAIN)}.` });
  if (span(ICE)) notes.push({ key: 'ice', text: `Freezing rain, sleet or snow in the forecast, ${span(ICE)}.` });
  if (span(FOG)) notes.push({ key: 'fog', text: `Fog in the forecast, ${span(FOG)}.` });

  const seen = new Set();
  const active = alerts.filter((a) => overlaps(a, from, day.sunset) && !seen.has(a.event) && seen.add(a.event));
  return { ...base, state: 'ok', facts, notes, alerts: active.map((a) => ({ event: a.event, ends: a.ends || a.expires || null })) };
}

// The next seven days, starting with today at the place itself.
export function describeWeek(fc, ctx = {}) {
  const now = ctx.now ?? Date.now();
  const today = new Date(now + fc.offset).toISOString().slice(0, 10);
  const days = fc.daily.filter((d) => d.date >= today).slice(0, 7);
  return days.map((d) => describeDay(d, fc.hourly, { ...ctx, now, offset: fc.offset, isToday: d.date === today }));
}

// Deep links that open the same spot in the apps coaches already use. Formats checked on 24 Nov 2026.
export const elsewhere = (lat, lng) => [
  { label: 'Windy', url: `https://www.windy.com/?${lat.toFixed(3)},${lng.toFixed(3)},12` },
  { label: 'NWS forecast', url: `https://forecast.weather.gov/MapClick.php?lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}` },
  { label: 'Lightning map', url: 'https://www.lightningmaps.org/' },
];
