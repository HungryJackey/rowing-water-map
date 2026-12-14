// Endpoints and layer definitions. Copied from the Outlook map (feeds called live on 3 Nov 2026),
// plus the Pravaek V2 backend, which supplies clubs, water status, source connections, tides,
// air quality, overflow reports, regattas and the local layers. That backend now runs as R4HW's own
// copy (backend/, published by the scheduled job and served by worker/api.js).

// Pravaek V2's own site (R4HW water map). The app never calls it: every /api/... request is same-origin.
// It is used only for credit links and the "Club scorecard sign-in" button, which still opens Pravaek's site.
export const PRAVAEK_SITE = 'https://r4hw-water-map.riversroots125.chatgpt.site';

export const BASEMAP = 'https://tiles.openfreemap.org/styles/positron';

const NOAA = 'https://mapservices.weather.noaa.gov';
const ARC_TILE = '&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image';

export const FEEDS = {
  radarTiles: 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png',
  qpeTiles: (layerId) => `${NOAA}/raster/rest/services/obs/rfc_qpe/MapServer/export?bbox={bbox-epsg-3857}${ARC_TILE}&layers=show:${layerId}`,
  qpf: (layerId) => `${NOAA}/vector/rest/services/precip/wpc_qpf/MapServer/${layerId}/query?where=1%3D1&outFields=qpf,valid_time,issue_time&returnGeometry=true&geometryPrecision=2&maxAllowableOffset=0.05&f=geojson`,
  alertTiles: `${NOAA}/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/export?bbox={bbox-epsg-3857}${ARC_TILE}&layers=show:1`,
  gauges: `${NOAA}/eventdriven/rest/services/water/riv_gauges/MapServer/0/query`,
  watershedTiles: `https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/export?bbox={bbox-epsg-3857}${ARC_TILE}&layers=show:4`,
  watershedQuery: 'https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/4/query',
  impairedTiles: `https://gispub.epa.gov/arcgis/rest/services/OW/ATTAINS_Assessment/MapServer/export?bbox={bbox-epsg-3857}${ARC_TILE}&layers=show:1,2&layerDefs=${encodeURIComponent(JSON.stringify({ 1: "isimpaired='Y'", 2: "isimpaired='Y'" }))}`,
  impairedQuery: (layerId) => `https://gispub.epa.gov/arcgis/rest/services/OW/ATTAINS_Assessment/MapServer/${layerId}/query`,
  forecast: 'https://api.open-meteo.com/v1/forecast',
  geocode: 'https://geocoding-api.open-meteo.com/v1/search',
  nwsAlerts: 'https://api.weather.gov/alerts/active',
  usgsLatest: 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items',
  usgsSites: 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/monitoring-locations/items',
};

// Rainfall steps in time order, oldest on the left. `qpe` ids are the NOAA "Image" sublayers.
export const RAIN_STEPS = [
  { id: 'qpe7d', label: '7 days', short: '7d', kind: 'observed', qpe: 56, title: 'Rain that fell in the last 7 days' },
  { id: 'qpe3d', label: '3 days', short: '3d', kind: 'observed', qpe: 40, title: 'Rain that fell in the last 3 days' },
  { id: 'qpe2d', label: '2 days', short: '2d', kind: 'observed', qpe: 36, title: 'Rain that fell in the last 2 days' },
  { id: 'qpe1d', label: '24 h', short: '24h', kind: 'observed', qpe: 28, title: 'Rain that fell in the last 24 hours' },
  { id: 'radar', label: 'Radar', short: 'Now', kind: 'now', title: 'Live radar: where it is raining now' },
  { id: 'qpf1', label: 'Day 1', short: 'Day 1', kind: 'forecast', qpf: 1, title: 'Rain forecast, first 24-hour period' },
  { id: 'qpf2', label: 'Day 2', short: 'Day 2', kind: 'forecast', qpf: 2, title: 'Rain forecast, second 24-hour period' },
  { id: 'qpf3', label: 'Day 3', short: 'Day 3', kind: 'forecast', qpf: 3, title: 'Rain forecast, third 24-hour period' },
  { id: 'qpf7', label: '7 days', short: '7d', kind: 'forecast', qpf: 11, title: 'Rain forecast, 7-day total' },
];

export const TONES = {
  ok: { color: '#3f9a6a', icon: 'check', label: 'Published guidance: go' },
  caution: { color: '#e0a21a', icon: 'warn', label: 'Published guidance: caution' },
  avoid: { color: '#b3261e', icon: 'x', label: 'Published guidance: avoid contact' },
  context: { color: '#1d4f91', icon: 'wave', label: 'Sensor or sample, no safety rating' },
  unusual: { color: '#b0569d', icon: 'q', label: 'Outside the source’s range' },
  historic: { color: '#AD8F72', icon: 'dot', label: 'Older lab sample, history only' },
  unknown: { color: '#8b929a', icon: 'x', label: 'Offline, old or no current status' },
};

// NWS flood categories use the agency's own colours.
export const FLOOD = {
  major: { color: '#cc33ff', label: 'Major flooding' },
  moderate: { color: '#ff0000', label: 'Moderate flooding' },
  minor: { color: '#ff9900', label: 'Minor flooding' },
  action: { color: '#ffff00', label: 'Near flood stage (action)' },
  no_flooding: { color: '#00cc00', label: 'Below flood stage' },
  unknown: { color: '#a8adb3', label: 'Not current or no flood stage set' },
};

// Parameter chips, in the pattern of the Reservoir Center map. Keys match words in v2 parameter names.
export const PARAMETERS = [
  { id: 'all', label: 'All' },
  { id: 'bacteria', label: 'Bacteria', match: /e\. ?coli|enterococc|bacteri/i, labs: true },
  { id: 'turbidity', label: 'Turbidity', match: /turbidity/i },
  { id: 'oxygen', label: 'Dissolved oxygen', match: /dissolved oxygen$/i },
  { id: 'ph', label: 'pH', match: /^ph$/i },
  { id: 'temp', label: 'Water temperature', match: /water temperature|^temperature$/i },
  { id: 'conductivity', label: 'Conductivity', match: /conductivity|conductance/i },
  { id: 'algae', label: 'Algae', match: /chlorophyll|green algae|cyanobacteria|phycocyanin/i },
  { id: 'chloride', label: 'Chloride', match: /chloride/i },
];

export const LAYER_GROUPS = [
  { title: 'On the water', layers: [
    { id: 'clubs', name: 'Clubs', on: true },
    { id: 'regattas', name: 'Regattas', on: true },
  ] },
  { title: 'Rain and weather', layers: [
    { id: 'rain', name: 'Rainfall', desc: 'Observed and forecast. NOAA', on: false, context: true },
    { id: 'alerts', name: 'Weather alerts', desc: 'Watches and warnings. National Weather Service', on: false, context: true },
    { id: 'gauges', name: 'River gauges', desc: 'Flood status. NOAA National Water Prediction Service', on: false },
  ] },
  { title: 'Water evidence', layers: [
    { id: 'evidence', name: 'Water-quality evidence', desc: 'Agency notices, sensors and lab samples', on: false },
    { id: 'impaired', name: 'Impaired waters', desc: 'EPA listing. Not a daily condition', on: false, context: true },
    { id: 'outfalls', name: 'Sewer outfalls', desc: 'Locations only, not live overflows. Zoom in', on: false },
    { id: 'wastewater', name: 'Wastewater plants', desc: 'EPA plant locations, not overflows. Zoom in', on: false },
    { id: 'blooms', name: 'Bloom reports', desc: 'State and federal reports. Zoom in', on: false },
  ] },
  { title: 'Land', layers: [
    { id: 'watersheds', name: 'Watersheds', desc: 'HUC8 boundaries. USGS', on: false, context: true },
  ] },
];

export const LOCAL_LAYER_MIN_ZOOM = 10.5;

// The client's site. It has no member sign-up page yet (checked 24 Nov 2026), so "Get involved" opens its
// action page. TODO: point this at the sign-up page once it exists.
export const R4HW_JOIN = 'https://rowersforwater.org/action';

// ---- Pravaek V2 additions

// Official AirNow categories and colours. Pravaek V2 keeps these exactly, so this map does too.
export const AQI = {
  good: { label: 'Good', range: '0–50', color: '#00e400', ink: '#111' },
  moderate: { label: 'Moderate', range: '51–100', color: '#ffff00', ink: '#111' },
  sensitive: { label: 'Unhealthy for sensitive groups', range: '101–150', color: '#ff7e00', ink: '#111' },
  unhealthy: { label: 'Unhealthy', range: '151–200', color: '#ff0000', ink: '#fff' },
  'very-unhealthy': { label: 'Very unhealthy', range: '201–300', color: '#8f3f97', ink: '#fff' },
  hazardous: { label: 'Hazardous', range: '301–500', color: '#7e0023', ink: '#fff' },
};

// Kinds of source connection in the Pravaek V2 shared API, in plain words. Kept apart, never averaged.
export const CONNECTION_KIND = {
  'official-advisory': 'Official advisory',
  measured: 'Measured',
  predicted: 'Predicted',
  weather: 'Weather',
  estimate: 'Model estimate',
};
