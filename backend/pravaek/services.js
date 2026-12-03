import {rainData} from './weather.js';
import {csoFeed} from './source-links.js';
const EPA_BASE='https://services.arcgis.com/cJ9YHowT8TU7DUyn/arcgis/rest/services/';
export const LAYER_SOURCES={wastewater:EPA_BASE+'National_Sewershed_Web_Map_Internal_WFL1/FeatureServer/1',pollution:EPA_BASE+'Combined_Sewer_Overflows/FeatureServer/0',state:EPA_BASE+'Harmful_Algal_Blooms_in_the_US/FeatureServer/0',bloomwatch:EPA_BASE+'bloomWatch_Public_view/FeatureServer/0'};
const serviceCache=new Map();
async function remote(url,format='json',ttl=900000){const hit=serviceCache.get(url);if(hit&&hit.until>Date.now())return hit.value;const r=await fetch(url,{signal:AbortSignal.timeout(18000),headers:{Accept:format==='json'?'application/json':format==='raw'?'*/*':'text/csv'}});if(!r.ok)throw Error('Source returned '+r.status);const v=format==='json'?await r.json():await r.text();if(v.error)throw Error('Source unavailable');if(serviceCache.size>200)serviceCache.clear();serviceCache.set(url,{value:v,until:Date.now()+ttl});return v;}
export function parseCSV(text){const rows=[];let row=[],field='',quote=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quote&&text[i+1]==='"'){field+='"';i++;}else quote=!quote;}else if(!quote&&(c===','||c==='\n')){row.push(field.replace(/\r$/,''));field='';if(c==='\n'){rows.push(row);row=[];}}else field+=c;}if(field||row.length){row.push(field);rows.push(row);}const head=rows.shift()||[];return rows.map(r=>Object.fromEntries(head.map((h,i)=>[h,r[i]||''])));}
const distance=(a,b)=>{const rad=Math.PI/180,x=(b.lat-a.lat)*rad,y=(b.lng-a.lng)*rad;return 6371*2*Math.asin(Math.sqrt(Math.sin(x/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(y/2)**2));};
async function features(key,bbox){const fields=key==='pollution'?'OBJECTID,facility_name,pf_state_waterbody_name,echo_dfr_link':key==='state'?'OBJECTID,Waterbody_Name,Category,Bloom_Date,SourceURL':'objectid,date,wtrbdyName,bloomsize,status';const q=new URLSearchParams({where:key==='bloomwatch'?"pubRelease = 'yes' AND (status <> 'not' OR status IS NULL)":'1=1',outFields:fields,geometry:bbox.join(','),geometryType:'esriGeometryEnvelope',inSR:'4326',outSR:'4326',spatialRel:'esriSpatialRelIntersects',f:'json',resultRecordCount:'1000'});const d=await remote(LAYER_SOURCES[key]+'/query?'+q);return {truncated:!!d.exceededTransferLimit,points:(d.features||[]).filter(f=>Number.isFinite(f.geometry?.x)&&Number.isFinite(f.geometry?.y)).map(f=>{const a=f.attributes;return {id:key+'-'+(a.OBJECTID??a.objectid),lat:f.geometry.y,lng:f.geometry.x,name:a.facility_name||a.Waterbody_Name||a.wtrbdyName||'Unnamed waterbody',date:a.Bloom_Date||a.date||null,description:key==='pollution'?'Outfall location only; not a live overflow':key==='state'?'State report compiled monthly; current advisory not verified':'Community bloom observation; not an official advisory',source:key==='pollution'?a.echo_dfr_link:key==='state'?a.SourceURL:'https://www.epa.gov/habs/bloomwatch',kind:key};})};}
export function normalizeWastewater(d){
 if(d.error||!Array.isArray(d.features))throw Error('EPA facility data unavailable');
 return d.features.filter(f=>Number.isFinite(f.geometry?.x)&&Number.isFinite(f.geometry?.y)&&Math.abs(f.geometry.x)<=180&&Math.abs(f.geometry.y)<=90).map(f=>{const a=f.attributes||{};return {id:'wastewater-'+a.OBJECTID,lat:f.geometry.y,lng:f.geometry.x,name:a.FACILITY_NAME||'Unnamed treatment plant',permit:a.Permit_Number||null,source:'https://www.epa.gov/cwns/sewersheds?tab=map',description:'Wastewater treatment plant. Location does not indicate an overflow or an upstream connection.',notes:a.Permit_Number?'Permit: '+a.Permit_Number:'Permit not supplied',kind:'wastewater'};});
}
async function wastewaterFeatures(bbox){
 const q=new URLSearchParams({where:'1=1',outFields:'OBJECTID,FACILITY_NAME,Permit_Number',geometry:bbox.join(','),geometryType:'esriGeometryEnvelope',inSR:'4326',outSR:'4326',spatialRel:'esriSpatialRelIntersects',f:'json',resultRecordCount:'1000',orderByFields:'OBJECTID ASC'});
 const points=[];let truncated=false;for(let page=0;page<20;page++){q.set('resultOffset',String(page*1000));const d=await remote(LAYER_SOURCES.wastewater+'/query?'+q,'json',86400000);points.push(...normalizeWastewater(d));truncated=!!d.exceededTransferLimit;if(!truncated)break;}return {points,truncated};
}
export async function nearbyWastewater(lat,lng){
 const dy=16.09344/111,dx=dy/Math.max(.01,Math.cos(lat*Math.PI/180));
 const d=await wastewaterFeatures([Math.max(-180,lng-dx),Math.max(-90,lat-dy),Math.min(180,lng+dx),Math.min(90,lat+dy)]);
 return {plants:d.points.map(p=>({...p,distanceMiles:distance({lat,lng},p)/1.609344})).filter(p=>p.distanceMiles<=10).sort((a,b)=>a.distanceMiles-b.distanceMiles).slice(0,5),radiusMiles:10,truncated:d.truncated,checkedAt:new Date().toISOString(),source:'https://www.epa.gov/cwns/sewersheds?tab=map'};
}
export async function layerData(kind,bbox){const keys=kind==='wastewater'?['wastewater']:kind==='pollution'?['pollution']:['state','bloomwatch'];const values=await Promise.allSettled(keys.map(k=>k==='wastewater'?wastewaterFeatures(bbox):features(k,bbox)));return {points:values.flatMap(v=>v.status==='fulfilled'?v.value.points:[]),sources:keys.map((k,i)=>({name:k,url:LAYER_SOURCES[k],available:values[i].status==='fulfilled',truncated:values[i].value?.truncated||false})),notice:kind==='wastewater'?'EPA wastewater plant locations, not overflow reports. Upstream connections are not verified.':kind==='blooms'?'Historical and community reports. Verify current state advisories; these pins do not automatically change club status.':'EPA outfall inventory. Active outfall does not mean an overflow is occurring.'};}
const USGS_API='https://api.waterdata.usgs.gov/ogcapi/v1/collections/';
export function validGaugeReading(f,now=Date.now()) {const p=f.properties||{},t=Date.parse(p.time);return p.value!==null&&p.value!==undefined&&p.value!==''&&Number.isFinite(Number(p.value))&&Number.isFinite(t)&&t<=now&&now-t<86400000&&((p.parameter_code==='00010'&&p.unit_of_measure==='degC')||(p.parameter_code==='00060'&&['ft^3/s','m^3/s'].includes(p.unit_of_measure))||(p.parameter_code==='00065'&&['ft','m'].includes(p.unit_of_measure)));}
async function gaugeFeatures(lat,lng,station=''){
 const q=station?{monitoring_location_id:station}:{bbox:[lng-.5,lat-.5,lng+.5,lat+.5].join(',')};
 const sets=await Promise.allSettled(['00010','00060','00065'].map(parameter_code=>remote(USGS_API+'latest-continuous/items?'+new URLSearchParams({f:'json',...q,parameter_code,limit:'1000'}),'json',300000)));
 if(sets.every(s=>s.status==='rejected'))throw Error('USGS readings unavailable');
 return sets.flatMap(s=>s.status==='fulfilled'?s.value.features||[]:[]).filter(f=>validGaugeReading(f)&&Array.isArray(f.geometry?.coordinates)&&f.geometry.coordinates.every(Number.isFinite)&&(!station||f.properties.monitoring_location_id===station)).map(f=>({...f,distanceKm:distance({lat,lng},{lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0]})})).sort((a,b)=>a.distanceKm-b.distanceKm||Date.parse(b.properties.time)-Date.parse(a.properties.time));
}
async function gaugeMetadata(id){if(!/^USGS-\d{8,15}$/.test(id))throw Error('Choose a valid USGS station');return remote(USGS_API+'monitoring-locations/items/'+id+'?f=json','json',86400000);}
export async function gaugeCandidates(lat,lng){const rows=await gaugeFeatures(lat,lng),ids=[...new Set(rows.filter(f=>f.distanceKm<=50).map(f=>f.properties.monitoring_location_id))].slice(0,30);const stations=await Promise.all(ids.map(async id=>{const r=rows.filter(f=>f.properties.monitoring_location_id===id);let name=id;try{name=(await gaugeMetadata(id)).properties.monitoring_location_name||id;}catch{}return {id,name,distanceKm:r[0].distanceKm,parameters:[...new Set(r.map(f=>f.properties.parameter_code==='00010'?'Temperature':f.properties.parameter_code==='00065'?'Water level':'Flow'))],latest:r.map(f=>f.properties.time).sort().at(-1)};}));return {stations,note:'Up to 30 nearby stations with readings less than 24 hours old, within 50 km and the local search box. Proximity does not confirm the same waterbody.'};}
export async function gaugeData(lat,lng,station=''){
 if(station&&!/^USGS-\d{8,15}$/.test(station))throw Error('Invalid USGS station');
 const f=await gaugeFeatures(lat,lng,station),id=station||(f.find(x=>x.properties.parameter_code!=='00065')||f[0])?.properties.monitoring_location_id;
 if(!id)return {temperature:null,flow:null,level:null,source:'https://api.waterdata.usgs.gov/',note:'No current gauge readings in the nearby search area'};
 const meta=await gaugeMetadata(id),coords=meta.geometry?.coordinates;if(!coords||!coords.every(Number.isFinite))throw Error('Station coordinates unavailable');
 const at=f.filter(f=>f.properties.monitoring_location_id===id).sort((a,b)=>Date.parse(b.properties.time)-Date.parse(a.properties.time));
 const value=code=>{const x=at.find(f=>f.properties.parameter_code===code);return x?{value:Number(x.properties.value),unit:x.properties.unit_of_measure,time:x.properties.time}:null;};
 return {station:id,name:meta.properties.monitoring_location_name||id,distanceKm:distance({lat,lng},{lat:coords[1],lng:coords[0]}),temperature:value('00010'),flow:value('00060'),level:value('00065'),source:'https://waterdata.usgs.gov/monitoring-location/'+id+'/',note:(station?'Club-selected station. ':'Automatically selected nearest reporting station. ')+'Context only; not bacteria testing or proof of conditions at the dock. Water level is gauge height relative to that station’s reference, not water depth at the launch. Provisional data. Readings older than 24 hours are shown as No data.'};
}
export async function historyData(lat,lng,parameter){const q=new URLSearchParams({lat:lat.toFixed(5),long:lng.toFixed(5),within:'1',characteristicName:parameter==='Enterococci'?'Enterococcus':'Escherichia coli',startDateLo:'01-01-'+(new Date().getUTCFullYear()-2),mimeType:'csv',zip:'no'});const source='https://www.waterqualitydata.us/data/Result/search?'+q;const csv=await remote(source,'text',3600000);if(csv.length>12000000)throw Error('Too many nearby records');return {source,radiusMiles:1,records:parseCSV(csv).filter(r=>r.ResultMeasureValue!==''&&Number.isFinite(Number(r.ResultMeasureValue))).map(r=>({date:r.ActivityStartDate,parameter:r.CharacteristicName,value:Number(r.ResultMeasureValue),unit:r['ResultMeasure/MeasureUnitCode'],station:r.MonitoringLocationIdentifier,qualifier:r.ResultDetectionConditionText||r.MeasureQualifierCode||'',method:r['ResultAnalyticalMethod/MethodIdentifier']||''})).sort((a,b)=>a.date.localeCompare(b.date)).slice(-120),note:'Nearby history, not an at-dock assessment; separate stations and units are not joined into one trend.'};}
export function normalizeTides(data){
 if(!Array.isArray(data?.predictions))throw Error('NOAA tide predictions unavailable');
 return data.predictions.filter(p=>/^(H|L)$/.test(p.type)&&/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(p.t)&&Number.isFinite(Date.parse(p.t.replace(' ','T')+':00Z'))).map(p=>({time:p.t.replace(' ','T')+':00Z',type:p.type,...(p.v!==undefined&&String(p.v).trim()!==''&&Number.isFinite(Number(p.v))?{height:Number(p.v)}:{})})).sort((a,b)=>a.time.localeCompare(b.time));
}
export async function tideData(station,now=Date.now()){
 if(!/^\d{7}$/.test(station||''))return {predictions:[],note:'No verified NOAA tide station assigned'};
 const date=n=>new Date(n).toISOString().slice(0,10).replaceAll('-','');
 const u='https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?'+new URLSearchParams({product:'predictions',application:'RowersForWater',begin_date:date(now-86400000),end_date:date(now+2*86400000),station,time_zone:'gmt',interval:'hilo',units:'english',datum:'MLLW',format:'json'});
 const d=await remote(u,'json',900000);return {predictions:normalizeTides(d),station,source:u,checkedAt:new Date(now).toISOString(),kind:'prediction'};
}
export async function serviceApi(request){const u=new URL(request.url);if(!u.pathname.startsWith('/api/context/')&&u.pathname!=='/api/layers')return null;try{let d;if(u.pathname==='/api/layers'){const bbox=(u.searchParams.get('bbox')||'').split(',').map(Number);if(bbox.length!==4||bbox.some(n=>!Number.isFinite(n))||bbox[0]<-180||bbox[2]>180||bbox[1]<-90||bbox[3]>90||bbox[0]>=bbox[2]||bbox[1]>=bbox[3])throw Error('Invalid map bounds');const kind=u.searchParams.get('kind');if(!['pollution','blooms','wastewater'].includes(kind))throw Error('Unknown layer');d=await layerData(kind,bbox);}else{const lat=Number(u.searchParams.get('lat')),lng=Number(u.searchParams.get('lng'));if(!u.searchParams.has('lat')||!u.searchParams.has('lng')||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)throw Error('Invalid coordinates');const type=u.pathname.split('/').pop();if(type==='live-overflows')d=await liveOverflowData(lat,lng,u.searchParams.get('club'));else if(type==='wastewater')d=await nearbyWastewater(lat,lng);else if(type==='upstream-wastewater')d=await upstreamWastewater(lat,lng);else if(type==='weather')d=await stormData(lat,lng);else if(type==='cso')d=await csoFeed(u.searchParams.get('provider'));else if(type==='gauge')d=await gaugeData(lat,lng,u.searchParams.get('gaugeStation')||'');else if(type==='stations')d=await gaugeCandidates(lat,lng);else if(type==='history')d=await historyData(lat,lng,u.searchParams.get('parameter'));else if(type==='rain')d=await rainData(lat,lng);else if(type==='tides')d=await tideData(u.searchParams.get('station'));else throw Error('Unknown context');}return Response.json(d,{headers:{'cache-control':'no-store'}});}catch(e){return Response.json({error:'No data',detail:e.message},{status:502,headers:{'cache-control':'no-store'}});}}

const stormCache=new Map();
export function normalizeStormAlerts(data,now=Date.now()){
 if(!Array.isArray(data?.features))throw Error('Invalid NWS response');
 const events=new Set(['Severe Thunderstorm Watch','Severe Thunderstorm Warning','Tornado Watch','Tornado Warning','Special Marine Warning','Dense Fog Advisory','Freezing Fog Advisory','Wind Advisory','High Wind Watch','High Wind Warning','Small Craft Advisory','Gale Watch','Gale Warning','Storm Watch','Storm Warning','Hurricane Force Wind Watch','Hurricane Force Wind Warning','Flash Flood Watch','Flash Flood Warning','Flood Watch','Flood Warning','Flood Advisory']);
 const seen=new Set();
 return data.features.flatMap(f=>{const p=f.properties||{},id=f.id||p.id,expires=Date.parse(p.expires),ends=Date.parse(p.ends);
 if(!id||seen.has(id)||!events.has(p.event)||p.status!=='Actual'||!['Alert','Update'].includes(p.messageType)||!Number.isFinite(expires)||expires<=now||(Number.isFinite(ends)&&ends<=now)||Date.parse(p.effective)>now)return [];
 seen.add(id);return [{id,event:p.event,headline:p.headline||p.event,description:p.description||'',instruction:p.instruction||'',area:p.areaDesc||'',sent:p.sent,expires:p.expires,ends:p.ends||null,warning:p.event.endsWith('Warning')}];
 }).sort((a,b)=>Number(b.warning)-Number(a.warning)||Date.parse(b.sent)-Date.parse(a.sent));
}
export async function stormData(lat,lng){
 const source='https://api.weather.gov/alerts/active?'+new URLSearchParams({point:lat+','+lng});
 const cached=stormCache.get(source);if(cached&&Date.now()-Date.parse(cached.checkedAt)<120000)return {...cached,alerts:cached.alerts.filter(a=>Date.parse(a.ends||a.expires)>Date.now()&&Date.parse(a.expires)>Date.now())};
 const r=await fetch(source,{headers:{Accept:'application/geo+json','User-Agent':'RowersForWater (https://rowersforwater.org)'},signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('National Weather Service unavailable ('+r.status+')');
 const alerts=normalizeStormAlerts(await r.json());const value={alerts,checkedAt:new Date().toISOString(),source};
 if(stormCache.size>500)stormCache.clear();stormCache.set(source,value);return value;
}

const UP_NLDI='https://api.water.usgs.gov/nldi/linked-data/';
const UP_OUTFALLS=EPA_BASE+'ECHO_NPDES_Facilities_Outfalls/FeatureServer/0';
export function upstreamDockEligible(h){return h.tidal!==true&&h.waterType==='fresh'&&!/unverified/i.test(h.locationType||'')&&/Admin-verified launch|Boathouse|Pilot advisory location/i.test(h.locationType||'');}
export function upstreamSegmentDistance(point,coords){
 let best=Infinity;const scale=Math.cos(point.lat*Math.PI/180),x=point.lng*scale,y=point.lat;
 for(let i=1;i<coords.length;i++){const a=coords[i-1],b=coords[i],ax=a[0]*scale,ay=a[1],dx=(b[0]-a[0])*scale,dy=b[1]-a[1],den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/den)):0;best=Math.min(best,Math.hypot(x-ax-t*dx,y-ay-t*dy)*111.2);}return best;
}
export function actualExternalOutfall(a){return a.latlong_type==='Permitted Feature'&&a.perm_feature_type_code==='EXO'&&Number.isFinite(a.latitude83)&&Number.isFinite(a.longitude83)&&Math.abs(a.latitude83)<=90&&Math.abs(a.longitude83)<=180;}
async function upstreamLocate(lat,lng){
 const d=await remote(UP_NLDI+'hydrolocation?'+new URLSearchParams({coords:`POINT(${lng} ${lat})`}),'json',86400000);const f=d.features?.find(f=>f.properties?.source==='indexed');
 if(!f||!f.properties.comid||!Array.isArray(f.geometry?.coordinates))return null;
 const [x,y]=f.geometry.coordinates;if(!Number.isFinite(x)||!Number.isFinite(y)||distance({lat,lng},{lat:y,lng:x})>.2)return null;return f;
}
export async function upstreamWastewater(lat,lng){
 const result={plants:[],state:'unknown',checkedAt:new Date().toISOString(),scopeKm:50,note:'Upstream connection unknown.'};
 const dock=await upstreamLocate(lat,lng);if(!dock)return {...result,note:'The map pin could not be matched to a river within 200 metres. Confirm the dock location.'};
 const comid=String(dock.properties.comid),networkUrl=UP_NLDI+'comid/'+encodeURIComponent(comid)+'/navigation/UT/flowlines?distance=50';
 const network=await remote(networkUrl,'json',86400000);if(!Array.isArray(network.features))throw Error('USGS river network unavailable');
 // Exclude the dock's whole reach because navigation may include its downstream portion.
 const lines=network.features.filter(f=>String(f.properties?.nhdplus_comid)!==comid&&f.geometry?.type==='LineString');
 const coords=lines.flatMap(f=>f.geometry.coordinates);if(!coords.length)return {...result,note:'No separate upstream river reaches returned; the dock reach remains unclassified.'};
 const bbox=[Math.min(...coords.map(p=>p[0]))-.02,Math.min(...coords.map(p=>p[1]))-.02,Math.max(...coords.map(p=>p[0]))+.02,Math.max(...coords.map(p=>p[1]))+.02];
 const inventory=await wastewaterFeatures(bbox),permits=[...new Set(inventory.points.map(p=>p.permit).filter(p=>/^[A-Z0-9]{9}$/.test(p||'')))];
 let partial=inventory.truncated||permits.length>80;const selected=permits.slice(0,80);if(!selected.length)return {...result,state:'checked',networkUrl,note:'No matching public wastewater permits found in the search area. This is not proof that no upstream plants exist.'};
 const q=new URLSearchParams({where:"external_permit_nmbr IN ("+selected.map(p=>"'"+p+"'").join(',')+")",outFields:'external_permit_nmbr,facility_name,perm_feature_nmbr,water_body_name,state_water_body_name,latlong_type,perm_feature_type_code,latitude83,longitude83',returnGeometry:'false',resultRecordCount:'1000',f:'json'});
 const outfalls=await remote(UP_OUTFALLS+'/query?'+q,'json',86400000);if(!Array.isArray(outfalls.features))throw Error('EPA outfalls unavailable');partial ||=!!outfalls.exceededTransferLimit;
 const candidates=outfalls.features.map(f=>f.attributes||{}).filter(actualExternalOutfall).map(a=>({a,lines:lines.filter(f=>upstreamSegmentDistance({lat:a.latitude83,lng:a.longitude83},f.geometry.coordinates)<=.1)})).filter(x=>x.lines.length);
 partial ||= candidates.length>12;const matches=[];let failed=0;
 await Promise.allSettled(candidates.slice(0,12).map(async({a,lines:near})=>{try{const loc=await upstreamLocate(a.latitude83,a.longitude83);if(!loc||!near.some(f=>String(f.properties.nhdplus_comid)===String(loc.properties.comid)))return;
 matches.push({name:a.facility_name,permit:a.external_permit_nmbr,outfall:a.perm_feature_nmbr,waterbody:a.state_water_body_name||a.water_body_name||'Not supplied',source:'https://echo.epa.gov/detailed-facility-report?fid='+encodeURIComponent(a.external_permit_nmbr),networkUrl,lat:a.latitude83,lng:a.longitude83});}catch{failed++;}}));
 const byPermit=new Map();for(const p of matches){const old=byPermit.get(p.permit);if(old){old.outfall=[...new Set((old.outfall+', '+p.outfall).split(', '))].join(', ');}else byPermit.set(p.permit,{...p});}
 return {...result,state:'checked',plants:[...byPermit.values()].sort((a,b)=>a.name.localeCompare(b.name)),partial:partial||failed>0,networkUrl,note:'EPA outfall coordinates match USGS upstream river reaches within a 50 km network search. Model-based connection, not field verification or proof of an overflow. The dock’s own reach is excluded; the plant inventory, search area and missing outfall coordinates can leave gaps.'};
}

// Discovered through the web map linked from King County's official CSO status page.
export const LIVE_CSO_URL='https://your.kingcounty.gov/dnrp/library/wastewater/cso/img/CSO_metadata.CSV';
export const LIVE_CSO_SOURCE='https://kingcounty.gov/en/dept/dnrp/waste-services/wastewater-treatment/sewer-system-services/cso-status.aspx';
export function csoPacificTime(value){
 const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2})$/.exec(value||'');if(!m)return null;
 const wall=Date.UTC(+m[3],+m[1]-1,+m[2],+m[4],+m[5]);let t=wall;
 for(let i=0;i<3;i++){const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t)).map(p=>[p.type,p.value]));t+=wall-Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);}
 return new Date(t).toISOString();
}
export function parseLiveCso(csv,now=Date.now()){
 if(!csv.startsWith('CSO_TagName,X_COORD,Y_COORD,Name,DSN,DateTime,Status'))throw Error('Overflow feed format changed');
 const states={CurrentlyOverflowing:'Reported overflowing now',OverflowLast48hrs:'Reported overflow in the last 48 hours',NoRecentOverflow:'No recent overflow reported',NoData:'Status unavailable'};
 const rows=parseCSV(csv).filter(r=>r.Name&&!/dummy/i.test(r.Name)&&+r.Y_COORD>47.4&&+r.Y_COORD<47.8&&+r.X_COORD> -122.6&&+r.X_COORD< -122.1);
 if(!rows.length)throw Error('No usable overflow locations');
 return rows.map(r=>{const observedAt=csoPacificTime(r.DateTime),age=observedAt?now-Date.parse(observedAt):Infinity,fresh=age>=-300000&&age<=5400000;return {id:r.CSO_TagName,name:r.Name,outfall:r.DSN,lat:+r.Y_COORD,lng:+r.X_COORD,observedAt,sourceTime:r.DateTime+' Pacific time',rawStatus:r.Status,state:fresh?(states[r.Status]||'Status unavailable'):'Status unknown: update is too old',active:fresh&&r.Status==='CurrentlyOverflowing',recent:fresh&&r.Status==='OverflowLast48hrs',unknown:!fresh||!states[r.Status]||r.Status==='NoData',start:null,end:null};});
}
export async function liveOverflowData(lat,lng,clubId){
 const region=overflowRegion(clubId,lat,lng);if(region)return regionalOverflowData(region);
 if(lat<47.4||lat>47.8||lng< -122.6||lng> -122.1)return {coverage:false,events:[],notice:'No automatic live overflow feed connected for this area.'};
 const rows=parseLiveCso(await remote(LIVE_CSO_URL,'raw',300000));
 const distance=(r)=>{const rad=Math.PI/180,a=Math.sin((r.lat-lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(r.lat*rad)*Math.sin((r.lng-lng)*rad/2)**2;return 3958.8*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));};
 const events=rows.map(r=>({...r,distanceMiles:distance(r)})).filter(r=>r.distanceMiles<=3).sort((a,b)=>(Number(b.active)*3+Number(b.recent)*2+Number(b.unknown))-(Number(a.active)*3+Number(a.recent)*2+Number(a.unknown))||a.distanceMiles-b.distanceMiles);
 return {coverage:true,source:LIVE_CSO_SOURCE,feed:LIVE_CSO_URL,checkedAt:new Date().toISOString(),radiusMiles:3,events,notice:'King County / Seattle preliminary reports. The source updates every 10 minutes. Locations are within 3 miles of the club pin; the same waterway and impact at the dock have not been verified. Exact overflow start and end times are not supplied. No recent report does not mean the water is safe.'};
}

// Named rowing-water connections already documented in public-matches.js.
export function overflowRegion(id,lat,lng){
 const charles=['usrowing-92786','usrowing-92166','usrowing-91920','usrowing-91850','riverside','usrowing-92346','usrowing-92098'];
 if(charles.includes(id)&&lat>42.3&&lat<42.4&&lng> -71.2&&lng< -71)return 'charles';
 if(['usrowing-92254','usrowing-93988'].includes(id)&&lat>45.4&&lat<45.7&&lng> -122.8&&lng< -122.5)return 'portland';
 return null;
}
export function regionalEventStatus(e,now=Date.now()){
 if(e.state==='Retracted')return 'Retracted report';
 if(!e.timingValid)return 'Reported event; exact timing not verified';
 if(!e.end)return 'End not reported; current activity unknown';
 const end=Date.parse(e.end);if(end>now)return 'Timing needs review';
 return now-end<=48*3600000?'Ended; within 48-hour caution period':'Ended; historical report';
}
export function parsePortlandAdvisory(html){
 const section=html.split('Current CSO Advisories:')[1]?.split('CSO Advisory Notifications:')[0];
 if(!section)throw Error('Current advisory section not found');
 const text=section.replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
 if(!text||text.length>3000)throw Error('Current advisory section unreadable');
 return {text,noAdvisory:/^There is no current CSO advisory in effect[.]?$/.test(text)};
}
export async function regionalOverflowData(region){
 if(region==='charles'){
  const feeds=await Promise.all(['mwra','cambridge'].map(async provider=>{try{const f=await csoFeed(provider);return {...f,events:f.events.filter(e=>/\bCharles River\b/i.test(e.area)).map(e=>({...e,status:regionalEventStatus(e)})).sort((a,b)=>(Date.parse(b.reportedDate)||0)-(Date.parse(a.reportedDate)||0))};}catch(e){return {provider,name:provider==='mwra'?'MWRA':'Cambridge',error:e.message,events:[]};}}));
  return {coverage:true,regional:true,region,title:'Charles River overflow reports',checkedAt:new Date().toISOString(),feeds,notice:'MWRA and Cambridge public notifications, filtered to reports naming the Charles River. These are event reports, not live sensors. They do not cover every sewer operator. Missing end times do not prove an overflow is still happening. Impact at this dock has not been verified.'};
 }
 const url='https://www.portland.gov/bes/big-pipe-tracker';const advisory=parsePortlandAdvisory(await remote(url,'raw',300000));
 return {coverage:true,regional:true,region,title:'Willamette River CSO advisory',checkedAt:new Date().toISOString(),advisory,source:url,notice:'Portland Environmental Services current CSO advisory notice. This covers the Big Pipe system, not every possible sewage spill. A notice with no current advisory does not establish safe water. Follow the official notice for its affected river reach and updates.'};
}
