// The map and its layers. Each layer turns on and off on its own, and a failed feed only affects that layer.
// This is the Outlook map file. Merged-map changes: club pins carry the Pravaek V2 water status (in Outlook's
// tone colours and glyphs), and Pravaek's wastewater-plant layer joins the outfall and bloom layers.
import { BASEMAP, FEEDS, FLOOD, LAYER_GROUPS, LOCAL_LAYER_MIN_ZOOM, PARAMETERS, RAIN_STEPS, TONES } from './config.js';
import { gaugesInBox, localLayer, statusOf, store } from './data.js';
import { esc, fmtDateRange, isoDay, labTone, measurementTone, regattaPhase, stationSignal, daysUntil, safeUrl } from './util.js';

const maplibregl = window.maplibregl;
export let map;

export const state = {
  on: Object.fromEntries(LAYER_GROUPS.flatMap((g) => g.layers.map((l) => [l.id, l.on]))),
  rainStep: 'qpe2d',
  parameter: 'all',
  regattaWindow: 'upcoming',
  onPick: () => {},
  onSpot: () => {},
  onNote: () => {},
  onLayerError: () => {},
};

const FIRST_LABEL = { id: null };
let mapReady = false;

const glyphs = {
  check: (c, s) => { c.beginPath(); c.moveTo(s * 0.32, s * 0.52); c.lineTo(s * 0.45, s * 0.64); c.lineTo(s * 0.68, s * 0.38); c.stroke(); },
  warn: (c, s) => { c.beginPath(); c.moveTo(s * 0.5, s * 0.3); c.lineTo(s * 0.5, s * 0.54); c.stroke(); c.beginPath(); c.arc(s * 0.5, s * 0.68, s * 0.035, 0, 7); c.fill(); },
  x: (c, s) => { c.beginPath(); c.moveTo(s * 0.37, s * 0.39); c.lineTo(s * 0.63, s * 0.65); c.moveTo(s * 0.63, s * 0.39); c.lineTo(s * 0.37, s * 0.65); c.stroke(); },
  wave: (c, s) => { c.beginPath(); c.moveTo(s * 0.3, s * 0.54); c.quadraticCurveTo(s * 0.4, s * 0.4, s * 0.5, s * 0.54); c.quadraticCurveTo(s * 0.6, s * 0.68, s * 0.7, s * 0.54); c.stroke(); },
  q: (c, s) => { c.font = `700 ${s * 0.38}px "Space Grotesk", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', s * 0.5, s * 0.54); },
  dot: (c, s) => { c.beginPath(); c.arc(s * 0.5, s * 0.53, s * 0.09, 0, 7); c.fill(); },
};

function dropImage(tone, size = 60) {
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  const t = TONES[tone];
  const s = size;
  const path = () => {
    c.beginPath();
    c.moveTo(s * 0.5, s * 0.05);
    c.bezierCurveTo(s * 0.62, s * 0.24, s * 0.82, s * 0.38, s * 0.82, s * 0.6);
    c.arc(s * 0.5, s * 0.6, s * 0.32, 0, Math.PI);
    c.bezierCurveTo(s * 0.18, s * 0.38, s * 0.38, s * 0.24, s * 0.5, s * 0.05);
    c.closePath();
  };
  c.translate(0, s * 0.015);
  path();
  c.lineWidth = s * 0.07;
  c.strokeStyle = '#fff';
  c.stroke();
  if (tone === 'unknown') {
    c.fillStyle = '#fff'; c.fill();
    c.setLineDash([s * 0.09, s * 0.06]);
    c.lineWidth = s * 0.05; c.strokeStyle = t.color; c.stroke();
    c.setLineDash([]);
    c.strokeStyle = t.color; c.fillStyle = t.color;
  } else {
    c.fillStyle = t.color; c.fill();
    c.strokeStyle = '#fff'; c.fillStyle = '#fff';
  }
  c.lineWidth = s * 0.085; c.lineCap = 'round'; c.lineJoin = 'round';
  c.translate(0, s * 0.07);
  glyphs[t.icon](c, s);
  return cv;
}

function diamondImage(fill, ring = '#fff', size = 48) {
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  const s = size;
  c.beginPath();
  c.moveTo(s / 2, s * 0.06); c.lineTo(s * 0.94, s / 2); c.lineTo(s / 2, s * 0.94); c.lineTo(s * 0.06, s / 2); c.closePath();
  c.fillStyle = fill; c.fill();
  c.lineWidth = s * 0.08; c.strokeStyle = ring; c.stroke();
  return cv;
}

function triangleImage(color, size = 40) {
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  c.beginPath();
  c.moveTo(size / 2, size * 0.1); c.lineTo(size * 0.92, size * 0.88); c.lineTo(size * 0.08, size * 0.88); c.closePath();
  c.fillStyle = color; c.fill();
  c.lineWidth = size * 0.09; c.strokeStyle = '#123'; c.stroke();
  return cv;
}

// A club with a current Pravaek V2 status: a round pin in the Outlook tone colour, with the same glyph the
// evidence drops use (check, !, x), so colour is never the only signal.
function statusDotImage(tone, size = 44) {
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  const s = size;
  c.beginPath(); c.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2);
  c.fillStyle = TONES[tone].color; c.fill();
  c.lineWidth = s * 0.08; c.strokeStyle = '#fff'; c.stroke();
  c.strokeStyle = '#fff'; c.fillStyle = '#fff';
  c.lineWidth = s * 0.09; c.lineCap = 'round'; c.lineJoin = 'round';
  c.translate(0, -s * 0.03);
  glyphs[TONES[tone].icon](c, s);
  return cv;
}

// Wastewater plant: a navy rounded square, so it never reads as a club pin or an outfall dot.
function plantImage(size = 30) {
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  const r = size * 0.18; const a = size * 0.12; const b = size * 0.88;
  c.beginPath();
  c.moveTo(a + r, a); c.arcTo(b, a, b, b, r); c.arcTo(b, b, a, b, r); c.arcTo(a, b, a, a, r); c.arcTo(a, a, b, a, r); c.closePath();
  c.fillStyle = '#0F4068'; c.fill();
  c.lineWidth = size * 0.1; c.strokeStyle = '#fff'; c.stroke();
  return cv;
}

function addImg(name, cv) {
  const ctx = cv.getContext('2d');
  map.addImage(name, ctx.getImageData(0, 0, cv.width, cv.height), { pixelRatio: 2 });
}

export const iconURL = {
  drop: (tone) => dropImage(tone).toDataURL(),
  diamond: (fill) => diamondImage(fill).toDataURL(),
  status: (tone) => statusDotImage(tone).toDataURL(),
  plant: () => plantImage().toDataURL(),
};

// The basemap is OpenMapTiles "Positron" recoloured to the R4HW palette: warm paper land, brand-blue water.
function restyleBasemap() {
  const layers = map.getStyle().layers;
  for (const l of layers) {
    const id = l.id;
    if (l.type === 'background') map.setPaintProperty(id, 'background-color', '#F6F1EB');
    if (l.type === 'fill' && /water/.test(id)) map.setPaintProperty(id, 'fill-color', '#BCD6EA');
    if (l.type === 'line' && /waterway/.test(id)) {
      map.setPaintProperty(id, 'line-color', '#9CC3E0');
      map.setPaintProperty(id, 'line-opacity', 1);
      map.setLayerZoomRange(id, 5, 24);
    }
    if (l.type === 'fill' && /park|wood|grass|landcover/.test(id)) map.setPaintProperty(id, 'fill-color', '#E7E8D8');
    if (l.type === 'fill' && /residential|landuse/.test(id)) map.setPaintProperty(id, 'fill-color', '#EFE9E1');
    if (l.type === 'fill' && /building/.test(id)) map.setPaintProperty(id, 'fill-color', '#E9E2D9');
    if (l.type === 'line' && /boundary|admin/.test(id)) map.setPaintProperty(id, 'line-color', '#C9BBAB');
    if (l.type === 'symbol') {
      if (/water|river|lake|sea|ocean/.test(id)) {
        map.setPaintProperty(id, 'text-color', '#1B629D');
      } else if (/place|label/.test(id)) {
        map.setPaintProperty(id, 'text-color', '#514941');
      }
      if (!FIRST_LABEL.id) FIRST_LABEL.id = id;
    }
  }
}

const geo = (rows, toProps, lat = 'lat', lng = 'lng') => ({
  type: 'FeatureCollection',
  features: rows.map((r) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [r[lng], r[lat]] }, properties: toProps(r) })),
});

export function venueSummary(v, today = isoDay()) {
  const events = store.eventsByVenue.get(v.id) || [];
  const upcoming = events.filter((e) => ['upcoming', 'now'].includes(regattaPhase(e, today))).sort((a, b) => a.start_date.localeCompare(b.start_date));
  return { events, upcoming, next: upcoming[0] || null };
}

function regattaGeoJSON() {
  const today = isoDay();
  const rows = [];
  for (const v of store.venues) {
    if (!v.mapped) continue; // organizer listing without a map point: listed, never pinned
    const { events, upcoming, next } = venueSummary(v, today);
    if (state.regattaWindow === 'upcoming' && !next) continue;
    const soon = next && daysUntil(next.start_date, today) <= 30;
    rows.push({ ...v, vid: v.id, count: state.regattaWindow === 'upcoming' ? upcoming.length : events.length, icon: soon ? 'regatta-soon' : next ? 'regatta-next' : 'regatta-past', next_name: next?.name || '', next_when: next ? fmtDateRange(next.start_date, next.end_date) : '', flagship: events.some((e) => e.flagship) ? 1 : 0 });
  }
  return geo(rows, (r) => ({ kind: 'venue', id: r.vid, name: r.name, count: r.count, icon: r.icon, next_name: r.next_name, next_when: r.next_when, flagship: r.flagship }));
}

export function refreshRegattas() {
  map?.getSource('regattas')?.setData(regattaGeoJSON());
}

export function evidenceGeoJSON(now = Date.now()) {
  const ev = store.evidence;
  if (!ev) return geo([], () => ({}));
  const param = PARAMETERS.find((p) => p.id === state.parameter);
  const rows = [];
  for (const s of ev.stations) {
    if (s.latitude == null || s.longitude == null) continue;
    if (param.id === 'all') {
      rows.push({ kind: 'station', id: s.station_id, name: s.name, lat: s.latitude, lng: s.longitude, tone: stationSignal(s, now).tone });
    } else if (param.match) {
      const ms = ev.measurements.filter((m) => m.station_id === s.station_id && param.match.test(m.parameter));
      if (!ms.length) continue;
      const tones = ms.map((m) => measurementTone(m, now));
      rows.push({ kind: 'station', id: s.station_id, name: s.name, lat: s.latitude, lng: s.longitude, tone: tones.includes('unusual') ? 'unusual' : tones.includes('context') ? 'context' : 'unknown' });
    }
  }
  if (param.id === 'all' || param.labs) {
    for (const l of ev.labs || []) {
      if (l.lat == null) continue;
      if (param.labs && !param.match.test(l.parameter)) continue;
      rows.push({ kind: 'lab', id: l.id, name: l.name, lat: l.lat, lng: l.lng, tone: labTone(l, now) });
    }
  }
  const priority = { historic: 0, unknown: 1, context: 2, unusual: 3, ok: 4, caution: 5, avoid: 6 };
  return geo(rows, (r) => ({ kind: r.kind, id: r.id, name: r.name, tone: r.tone, icon: `drop-${r.tone}`, order: priority[r.tone] }));
}

export function refreshEvidence() {
  map?.getSource('evidence')?.setData(evidenceGeoJSON());
}

function addRaster(id, tiles, before, opts = {}) {
  map.addSource(id, { type: 'raster', tiles: [tiles], tileSize: 256, ...opts.source });
  map.addLayer({ id, type: 'raster', source: id, layout: { visibility: 'none' }, paint: { 'raster-opacity': opts.opacity ?? 0.75, 'raster-fade-duration': 200 } }, before);
}

function qpfColor() {
  // Same bins and colours as NOAA's observed-rain legend, so past and future read on one scale.
  const stops = store.legend.filter((l) => /to|≥/.test(l.label));
  const expr = ['step', ['get', 'qpf'], 'rgba(0,0,0,0)'];
  for (const s of stops) expr.push(parseFloat(s.label.replace('≥ ', '').split(' ')[0]), s.color);
  return expr;
}

// Clubs split in two: those with a current Pravaek status are drawn on their own, never hidden in a cluster
// (as on the Pravaek map); the rest keep Outlook's clustered location pins.
const STATUS_ORDER = { context: 1, ok: 2, caution: 3, avoid: 4 };

function clubGeoJSON(withStatus) {
  const now = Date.now();
  const rows = [];
  for (const c of store.clubs) {
    const tone = statusOf(c.id, now).tone;
    if ((tone !== 'unknown') === withStatus) rows.push({ ...c, tone });
  }
  return geo(rows, (c) => ({ kind: 'club', id: c.id, name: c.name, q: c.location_quality === 'directory' ? 0 : 1, tone: c.tone, icon: `club-${c.tone}`, order: STATUS_ORDER[c.tone] || 0 }));
}

export function refreshClubs() {
  map?.getSource('clubs')?.setData(clubGeoJSON(false));
  map?.getSource('club-status')?.setData(clubGeoJSON(true));
}

function addCoreLayers() {
  const before = FIRST_LABEL.id;
  addRaster('watersheds', FEEDS.watershedTiles, before, { opacity: 0.8, source: { attribution: 'Watersheds: USGS WBD' } });
  addRaster('impaired', FEEDS.impairedTiles, before, { opacity: 0.85, source: { attribution: 'Impaired waters: US EPA ATTAINS', minzoom: 7 } });
  addRaster('alerts', FEEDS.alertTiles, before, { opacity: 0.55, source: { attribution: 'Alerts: NOAA/NWS' } });
  addRaster('rain-radar', FEEDS.radarTiles, before, { opacity: 0.7, source: { attribution: 'Radar: NEXRAD via Iowa Environmental Mesonet' } });
  for (const st of RAIN_STEPS.filter((s) => s.qpe)) addRaster(`rain-${st.id}`, FEEDS.qpeTiles(st.qpe), before, { opacity: 0.72, source: { attribution: 'Observed rain: NOAA River Forecast Centers' } });

  map.addSource('rain-qpf', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: 'Forecast rain: NOAA Weather Prediction Center' });
  map.addLayer({ id: 'rain-qpf', type: 'fill', source: 'rain-qpf', layout: { visibility: 'none', 'fill-sort-key': ['get', 'qpf'] }, paint: { 'fill-color': qpfColor(), 'fill-opacity': 0.62, 'fill-antialias': false } }, before);

  map.addSource('watershed-pick', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'watershed-pick-fill', type: 'fill', source: 'watershed-pick', paint: { 'fill-color': '#AD8F72', 'fill-opacity': 0.12 } }, before);
  map.addLayer({ id: 'watershed-pick-line', type: 'line', source: 'watershed-pick', paint: { 'line-color': '#0F4068', 'line-width': 2 } }, before);

  for (const tone of Object.keys(TONES)) addImg(`drop-${tone}`, dropImage(tone));
  addImg('regatta-soon', diamondImage('#D1A94A', '#0F4068'));
  addImg('regatta-next', diamondImage('#0F4068'));
  addImg('regatta-past', diamondImage('#AD8F72'));
  for (const [k, v] of Object.entries(FLOOD)) addImg(`gauge-${k}`, triangleImage(v.color));
  for (const tone of ['ok', 'caution', 'avoid', 'context']) addImg(`club-${tone}`, statusDotImage(tone));
  addImg('plant', plantImage());

  // Clubs
  map.addSource('clubs', { type: 'geojson', data: clubGeoJSON(false), cluster: true, clusterMaxZoom: 11, clusterRadius: 44, attribution: 'Clubs: USRowing directory | Water data: the agency or program named on each club page' });
  map.addLayer({ id: 'clubs-cluster', type: 'circle', source: 'clubs', filter: ['has', 'point_count'], paint: {
    'circle-color': '#1B629D', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2,
    'circle-radius': ['step', ['get', 'point_count'], 14, 10, 18, 50, 23, 150, 28],
  } });
  map.addLayer({ id: 'clubs-count', type: 'symbol', source: 'clubs', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#fff' } });
  map.addLayer({ id: 'clubs-point', type: 'circle', source: 'clubs', filter: ['!', ['has', 'point_count']], paint: {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 6, 14, 9],
    'circle-color': ['case', ['==', ['get', 'q'], 1], '#1B629D', '#ffffff'],
    'circle-stroke-color': '#1B629D', 'circle-stroke-width': 2.5,
  } });
  map.addLayer({ id: 'clubs-label', type: 'symbol', source: 'clubs', minzoom: 11.5, filter: ['!', ['has', 'point_count']], layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-max-width': 11, 'text-optional': true }, paint: { 'text-color': '#0F4068', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } });

  // Clubs with an agency flag (agency colour) or a Pravaek V2 reading (neutral blue). Agency red on top.
  map.addSource('club-status', { type: 'geojson', data: clubGeoJSON(true) });
  map.addLayer({ id: 'club-status', type: 'symbol', source: 'club-status', layout: {
    'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'symbol-sort-key': ['get', 'order'],
    'icon-size': ['interpolate', ['linear'], ['zoom'], 3, 0.62, 10, 0.9, 14, 1],
    'text-field': ['step', ['zoom'], '', 11.5, ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-optional': true, 'text-max-width': 11,
  }, paint: { 'text-color': '#0F4068', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } });

  // River gauges
  map.addSource('gauges', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: 'Gauges: NOAA NWPS' });
  map.addLayer({ id: 'gauges', type: 'symbol', source: 'gauges', layout: { visibility: 'none', 'icon-image': ['concat', 'gauge-', ['get', 'flood_status']], 'icon-size': 0.8, 'icon-allow-overlap': true } });

  // Local Pravaek V2 layers
  for (const [id, color] of [['outfalls', '#514941'], ['blooms', '#3f7d4f']]) {
    map.addSource(id, { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: 'Outfalls and blooms: EPA ECHO, state reports' });
    map.addLayer({ id, type: 'circle', source: id, layout: { visibility: 'none' }, paint: { 'circle-radius': id === 'outfalls' ? 4.5 : 6.5, 'circle-color': color, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
  }
  map.addSource('wastewater', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: 'Wastewater plants: EPA sewersheds' });
  map.addLayer({ id: 'wastewater', type: 'symbol', source: 'wastewater', layout: { visibility: 'none', 'icon-image': 'plant', 'icon-size': 0.95, 'icon-allow-overlap': true } });

  // Water evidence: drop pins, in the pattern of the Reservoir Center map
  map.addSource('evidence', { type: 'geojson', data: geo([], () => ({})), attribution: 'Water evidence: CRWA, Reservoir Center, USGS, EPA, cities' });
  map.addLayer({ id: 'evidence', type: 'symbol', source: 'evidence', layout: { visibility: 'none', 'icon-image': ['get', 'icon'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 4, 0.55, 10, 0.95], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'symbol-sort-key': ['get', 'order'] } });

  // Regattas: venue diamonds with event counts
  map.addSource('regattas', { type: 'geojson', data: regattaGeoJSON(), attribution: 'Regattas: USRowing, row2k, event sites' });
  const regattaLayout = {
    'icon-image': ['get', 'icon'], 'icon-allow-overlap': true,
    'icon-size': ['interpolate', ['linear'], ['zoom'], 3, 0.74, 10, 1.05],
    'symbol-sort-key': ['match', ['get', 'icon'], 'regatta-next', 1, 2],
    'text-field': ['step', ['zoom'], '', 7, ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-optional': true, 'text-max-width': 11,
  };
  const regattaText = { 'text-color': '#0F4068', 'text-halo-color': '#fff', 'text-halo-width': 1.5 };
  // Venues with no upcoming date appear as you zoom in, so the national view shows what is coming up.
  map.addLayer({ id: 'regattas-past', type: 'symbol', source: 'regattas', minzoom: 4.6, filter: ['==', ['get', 'icon'], 'regatta-past'], layout: { ...regattaLayout, 'icon-size': ['interpolate', ['linear'], ['zoom'], 4.6, 0.5, 10, 0.85] }, paint: regattaText });
  map.addLayer({ id: 'regattas', type: 'symbol', source: 'regattas', filter: ['!=', ['get', 'icon'], 'regatta-past'], layout: regattaLayout, paint: regattaText });

  map.addSource('pick', { type: 'geojson', data: geo([], () => ({})) });
  map.addLayer({ id: 'pick', type: 'circle', source: 'pick', paint: { 'circle-radius': 15, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#D1A94A', 'circle-stroke-width': 3.5 } });
}

const CLICKABLE = ['club-status', 'evidence', 'regattas', 'regattas-past', 'gauges', 'blooms', 'wastewater', 'outfalls', 'clubs-point', 'clubs-cluster'];

function pickAt(point) {
  const pad = 9;
  const box = [[point.x - pad, point.y - pad], [point.x + pad, point.y + pad]];
  const live = CLICKABLE.filter((id) => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
  const found = map.queryRenderedFeatures(box, { layers: live });
  if (!found.length) return null;
  // Overlapping pins: the top layer wins, then whichever pin is closest to the finger.
  const dist = (f) => {
    const p = map.project(f.geometry.coordinates);
    return (p.x - point.x) ** 2 + (p.y - point.y) ** 2;
  };
  found.sort((a, b) => CLICKABLE.indexOf(a.layer.id) - CLICKABLE.indexOf(b.layer.id) || dist(a) - dist(b));
  return found[0];
}

function bindInteractions() {
  map.on('click', async (e) => {
    const f = pickAt(e.point);
    if (!f) {
      if (LAYER_GROUPS.flatMap((g) => g.layers).some((l) => l.context && state.on[l.id])) state.onSpot(e.lngLat.lat, e.lngLat.lng);
      return;
    }
    if (f.layer.id === 'clubs-cluster') {
      const zoom = await map.getSource('clubs').getClusterExpansionZoom(f.properties.cluster_id);
      map.easeTo({ center: f.geometry.coordinates, zoom: zoom + 0.2 });
      return;
    }
    state.onPick(f.properties, f.geometry.coordinates);
  });

  const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, maxWidth: '260px' });
  map.on('mousemove', (e) => {
    const f = pickAt(e.point);
    map.getCanvas().style.cursor = f ? 'pointer' : '';
    if (!f || f.layer.id === 'clubs-cluster') { tip.remove(); return; }
    const p = f.properties;
    let sub = '';
    if (p.kind === 'venue') sub = p.next_name ? `Next: ${p.next_name}, ${p.next_when}` : 'No upcoming date published';
    if (p.kind === 'club') sub = p.tone && p.tone !== 'unknown' ? (statusOf(p.id).agency ? `Flag posted by ${statusOf(p.id).setBy}` : 'Public water data nearby, no agency flag') : p.q ? 'Boathouse or verified launch' : 'Directory pin, may be an office or campus';
    if (p.flood_status) sub = FLOOD[p.flood_status].label;
    tip.setLngLat(f.geometry.coordinates).setHTML(`${esc(p.name || p.location)}${sub ? `<span class="tip-sub">${esc(sub)}</span>` : ''}`).addTo(map);
  });
  map.on('mouseout', () => tip.remove());

  let timer;
  map.on('moveend', () => {
    clearTimeout(timer);
    timer = setTimeout(refreshViewportLayers, 250);
  });
}

// ---- layers that depend on the viewport
let gaugeSerial = 0;
async function refreshGauges() {
  if (!state.on.gauges) return;
  const serial = ++gaugeSerial;
  const b = map.getBounds();
  const floodOnly = map.getZoom() < 7.5;
  try {
    const d = await gaugesInBox(b.getWest(), b.getSouth(), b.getEast(), b.getNorth(), floodOnly);
    if (serial !== gaugeSerial) return;
    map.getSource('gauges').setData(d);
    state.onLayerError('gauges', null);
    state.onNote('gauges', floodOnly ? `Showing only gauges at or above action stage (${d.features.length}). Zoom in to see all.` : null);
  } catch {
    if (serial === gaugeSerial) state.onLayerError('gauges', 'NOAA gauge feed did not respond. Try again shortly.');
  }
}

let localSerial = 0;
const LOCAL_KIND = { outfalls: 'pollution', blooms: 'blooms', wastewater: 'wastewater' };
async function refreshLocalLayers() {
  const active = Object.keys(LOCAL_KIND).filter((k) => state.on[k]);
  if (!active.length) return;
  const serial = ++localSerial;
  if (map.getZoom() < LOCAL_LAYER_MIN_ZOOM) {
    for (const k of active) map.getSource(k).setData(geo([], () => ({})));
    state.onNote('local', 'Zoom in to a roughly 10-mile area to see outfalls, wastewater plants and bloom reports.');
    return;
  }
  state.onNote('local', null);
  const b = map.getBounds();
  await Promise.allSettled(active.map(async (k) => {
    try {
      const d = await localLayer(LOCAL_KIND[k], [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
      if (serial !== localSerial) return;
      map.getSource(k).setData(geo(d.points || [], (p) => ({ kind: k, id: p.id, name: p.name, description: p.description, source: safeUrl(p.source) || '', date: p.date ?? '' })));
      state.onLayerError(k, null);
    } catch {
      if (serial === localSerial) state.onLayerError(k, 'This layer’s source did not respond.');
    }
  }));
}

function refreshViewportLayers() {
  refreshGauges();
  refreshLocalLayers();
  if (state.on.impaired) state.onNote('impaired', map.getZoom() < 7 ? 'Zoom in to see impaired-water listings.' : null);
}

// ---- rain
const qpfCache = new Map();
let rainSerial = 0;
export async function setRainStep(stepId) {
  state.rainStep = stepId;
  const step = RAIN_STEPS.find((s) => s.id === stepId);
  if (!mapReady) return { step };
  const on = state.on.rain;
  for (const s of RAIN_STEPS) {
    if (s.qpe) map.setLayoutProperty(`rain-${s.id}`, 'visibility', on && s.id === stepId ? 'visible' : 'none');
  }
  map.setLayoutProperty('rain-radar', 'visibility', on && stepId === 'radar' ? 'visible' : 'none');
  map.setLayoutProperty('rain-qpf', 'visibility', on && step.qpf ? 'visible' : 'none');
  if (!on || !step.qpf) return { step };
  const serial = ++rainSerial;
  try {
    if (!qpfCache.has(step.id) || Date.now() - qpfCache.get(step.id).at > 3 * 3600e3) {
      const r = await fetch(FEEDS.qpf(step.qpf), { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(String(r.status));
      qpfCache.set(step.id, { at: Date.now(), data: await r.json() });
    }
    if (serial !== rainSerial) return { step };
    const data = qpfCache.get(step.id).data;
    map.getSource('rain-qpf').setData(data);
    state.onLayerError('rain', null);
    const p = data.features?.[0]?.properties;
    return { step, valid: p?.valid_time, issued: p?.issue_time, areas: data.features?.length || 0 };
  } catch {
    state.onLayerError('rain', 'The NOAA forecast did not load. Try again shortly.');
    return { step, error: true };
  }
}

// ---- turning layers on and off
const LAYER_IDS = {
  clubs: ['clubs-cluster', 'clubs-count', 'clubs-point', 'clubs-label', 'club-status'],
  regattas: ['regattas', 'regattas-past'],
  alerts: ['alerts'],
  gauges: ['gauges'],
  evidence: ['evidence'],
  impaired: ['impaired'],
  outfalls: ['outfalls'],
  blooms: ['blooms'],
  wastewater: ['wastewater'],
  watersheds: ['watersheds'],
};

export function setLayer(id, on) {
  state.on[id] = on;
  // A switch flipped before the map is ready is kept in state and applied on load.
  if (!mapReady) return null;
  if (id === 'rain') {
    return setRainStep(state.rainStep);
  }
  for (const lid of LAYER_IDS[id]) map.setLayoutProperty(lid, 'visibility', on ? 'visible' : 'none');
  if (id === 'gauges' && on) refreshGauges();
  if (id === 'gauges' && !on) state.onNote('gauges', null);
  if (LOCAL_KIND[id] && on) refreshLocalLayers();
  if (LOCAL_KIND[id] && !Object.keys(LOCAL_KIND).some((k) => state.on[k])) state.onNote('local', null);
  if (id === 'impaired' && on && map.getZoom() < 7) state.onNote('impaired', 'Zoom in to see impaired-water listings.');
  if (id === 'impaired' && (!on || map.getZoom() >= 7)) state.onNote('impaired', null);
  return null;
}

export function setPick(lat, lng) {
  map?.getSource('pick')?.setData(lat == null ? geo([], () => ({})) : geo([{ lat, lng }], () => ({})));
}

export function showWatershed(feature) {
  map?.getSource('watershed-pick')?.setData(feature ? { type: 'FeatureCollection', features: [feature] } : { type: 'FeatureCollection', features: [] });
}

export function fitUSA() {
  map.fitBounds([[-125, 24.5], [-66.5, 49.5]], { padding: mapPadding(36), duration: 700 });
}

export function mapPadding(base = 40) {
  const panel = document.getElementById('panel');
  const phone = matchMedia('(max-width: 860px)').matches;
  const rain = !document.getElementById('rainbar').hidden;
  const top = base + (rain ? (phone ? 96 : 110) : 0);
  return phone ? { top, left: 24, right: 24, bottom: panel.offsetHeight + 16 } : { top, left: base, right: base, bottom: base };
}

export function focusOn(lat, lng, minZoom = 11.5) {
  map.easeTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), minZoom), padding: mapPadding(40), duration: 650 });
}

export function initMap() {
  return new Promise((resolve, reject) => {
    map = new maplibregl.Map({
      container: 'map', style: BASEMAP, center: [-96, 38.5], zoom: 3.2, dragRotate: false, pitchWithRotate: false, touchPitch: false,
      attributionControl: { compact: true }, cooperativeGestures: false,
    });
    map.touchZoomRotate.disableRotation();
    new ResizeObserver(() => map.resize()).observe(document.getElementById('map'));
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    // style.load fires once the style is parsed, so the app does not wait for every tile before it responds.
    map.once('style.load', () => {
      try {
        restyleBasemap();
        addCoreLayers();
        bindInteractions();
        mapReady = true;
        for (const [id, on] of Object.entries(state.on)) setLayer(id, on);
        // OpenStreetMap's attribution guidelines let the credit collapse only after five seconds or once someone
        // uses the map. The (i) button brings it back.
        const collapseCredit = () => {
          const el = document.querySelector('.maplibregl-ctrl-attrib');
          el?.classList.remove('maplibregl-compact-show');
          el?.removeAttribute('open');
        };
        setTimeout(collapseCredit, 5000);
        map.on('movestart', (e) => { if (e.originalEvent) collapseCredit(); });
        map.once('click', collapseCredit);
        resolve(map);
      } catch (err) {
        reject(err);
      }
    });
    map.on('error', (e) => {
      // Only a failed style stops the map. A failed tile or overlay is handled by its own layer.
      if (!mapReady && e?.error?.status) reject(e.error);
    });
  });
}
