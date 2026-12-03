// Fixed public-source adapters. Remote content is data, never code or instructions.
function embeddedMapJson(html){
 const start=html.indexOf('.maps(');if(start<0)throw Error('County map data missing');
 let begin=html.indexOf('{',start),depth=0,quoted=false,escaped=false;
 for(let i=begin;i<html.length;i++){const c=html[i];if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;}else if(c==='"')quoted=true;else if(c==='{')depth++;else if(c==='}'&&--depth===0)return JSON.parse(html.slice(begin,i+1));}
 throw Error('Incomplete county map data');
}
const PORTLAND_IDS=['1732','7133','7134','7132','7131','1727','1729','7130'];
// Publisher-provided public browser read key, not a private credential.
const PUBLIC_RIVERKEEPER_KEY="sb_publishable_0tOyizQXXWnGq3AY4dP4pA_f5yISpMu";
// Official DRBC map station coordinates, retrieved November 10, 2026; matched by river mile.
const DRBC_STATIONS={"54.9":{"Name":"Reedy Island","RiverMile":54.9,"Latitude":39.512777,"Longitude":-75.553444},"60.6":{"Name":"Pea Patch Island","RiverMile":60.6,"Latitude":39.590833,"Longitude":-75.563722},"66":{"Name":"New Castle","RiverMile":66,"Latitude":39.654722,"Longitude":-75.546777},"71":{"Name":"Cherry Island","RiverMile":71,"Latitude":39.719722,"Longitude":-75.506777},"48.2":{"Name":"Liston Point","RiverMile":48.2,"Latitude":39.455,"Longitude":-75.56},"44":{"Name":"Smyrna River","RiverMile":44,"Latitude":39.367629,"Longitude":-75.458477},"36.6":{"Name":"Ship John Light","RiverMile":36.6,"Latitude":39.301388,"Longitude":-75.381944},"31":{"Name":"Mahon River","RiverMile":31,"Latitude":39.205555,"Longitude":-75.359444},"22.75":{"Name":"Elbow of Crosslege Shoal","RiverMile":22.75,"Latitude":39.18113,"Longitude":-75.271168},"16.5":{"Name":"South Joe Flogger Shoal","RiverMile":16.5,"Latitude":39.084763,"Longitude":-75.185513},"6.5":{"Name":"South Brown Shoal","RiverMile":6.5,"Latitude":38.924845,"Longitude":-75.098575},"74.9":{"Name":"Oldmans Point","RiverMile":74.9,"Latitude":39.768333,"Longitude":-75.474},"78.1":{"Name":"Markus Hook","RiverMile":78.1,"Latitude":39.798611,"Longitude":-75.430111},"87.9":{"Name":"Paulsboro","RiverMile":87.9,"Latitude":39.849487,"Longitude":-75.26173},"122.4":{"Name":"Florence Bend","RiverMile":122.4,"Latitude":40.127648,"Longitude":-74.815065},"131.04":{"Name":"Biles Channel","RiverMile":131.04,"Latitude":40.174465,"Longitude":-74.734848},"84":{"Name":"Eddystone","RiverMile":84,"Latitude":39.849139,"Longitude":-75.329628},"93.2":{"Name":"Navy Yard","RiverMile":93.2,"Latitude":39.880737,"Longitude":-75.172034},"104.75":{"Name":"Betsy Ross Bridge","RiverMile":104.75,"Latitude":39.985324,"Longitude":-75.066565},"100.2":{"Name":"Benjamin Franklin Bridge","RiverMile":100.2,"Latitude":39.953309,"Longitude":-75.136832},"110.7":{"Name":"Torresdale","RiverMile":110.7,"Latitude":40.040161,"Longitude":-74.98813},"117.8":{"Name":"Burlington Bristol Bridge","RiverMile":117.8,"Latitude":40.081534,"Longitude":-74.869559}};
export const IMPORT_SOURCES=[
...PORTLAND_IDS.map(id=>({id:'portland-'+id,name:'Portland Check the Rec · '+id,type:'portland',url:'https://www.portlandoregon.gov/bes/waterquality/results.cfm?location_id='+id})),{id:'orange-county',name:'Orange County Health Care Agency · current station advisories',type:'orange',url:'https://ocbeachinfo.com/'},

{id:'riverkeeper-hudson',name:'Riverkeeper · Hudson and tributary bacteria',type:'riverkeeper',contextOnly:true,url:'https://data.riverkeeper.org/recreation',fetchUrl:'https://ngrphiztvqzsktyrsehx.supabase.co/rest/v1/latest_wq_samples?select=*',locationUrl:'https://ngrphiztvqzsktyrsehx.supabase.co/storage/v1/object/public/assets/260623_HRE_SamplingLocations.geojson',publicReadKey:PUBLIC_RIVERKEEPER_KEY},
{id:'drbc-boat-run',name:'DRBC · Delaware Estuary monthly bacteria',type:'drbc',contextOnly:true,url:'https://www.nj.gov/drbc/programs/quality/boat-run.html'},
{id:'orsanco-weekly',name:'ORSANCO · Ohio River weekly report',type:'orsanco',contextOnly:true,url:'https://storymaps.arcgis.com/stories/3285908b38654125826ad56925d5d55c',fetchUrl:'https://www.arcgis.com/sharing/rest/content/items/3285908b38654125826ad56925d5d55c/data?f=json'},
{id:'fort-lauderdale-waterkeeper',name:'Miami Waterkeeper · Fort Lauderdale measured enterococci',type:'miami',contextOnly:true,url:'https://miamiwaterkeeper.org/water-quality/',fetchUrl:'https://docs.google.com/spreadsheets/d/e/2PACX-1vSvNIx_XmP7N5YBYVD4hXADdlRO5q63ow47bqydSsJXTWsBHERocBEvOdIU456SC7x0wQHeNX1jlCpa/pub?gid=1293382364&single=true&output=csv'},
{id:'king-county',name:'King County · seasonal swim-beach bacteria',type:'king',contextOnly:true,url:'https://kingcounty.gov/swimbeach/',fetchUrl:'https://data.kingcounty.gov/api/v3/views/mbzm-4r9y/export.csv?accessType=DOWNLOAD'},
{id:'baltimore',name:'Blue Water Baltimore · provisional bacteria samples',type:'baltimore',contextOnly:true,url:'https://baltimorewaterwatch.org/current-conditions',fetchUrl:'https://services7.arcgis.com/c8xL4vl5qpC34Rk7/arcgis/rest/services/Readings/FeatureServer/0/query?where=bacteria%20IS%20NOT%20NULL&outFields=OBJECTID,site_name_from_site_id,site_id_from_site_id,collection_datetime,bacteria,bacteria_units,latitude,longitude&orderByFields=collection_datetime%20DESC,OBJECTID%20DESC&resultRecordCount=2000&returnGeometry=false&f=json'},
{id:'miami-waterkeeper',name:'Miami Waterkeeper · Miami-Dade measured enterococci',type:'miami',url:'https://miamiwaterkeeper.org/water-quality/',fetchUrl:'https://docs.google.com/spreadsheets/d/e/2PACX-1vSvNIx_XmP7N5YBYVD4hXADdlRO5q63ow47bqydSsJXTWsBHERocBEvOdIU456SC7x0wQHeNX1jlCpa/pub?gid=993352322&single=true&output=csv'},{id:'nyc-water-check',name:'NYC Water Check',type:'nyc',url:'https://nycwatercheck.com/'},{id:'long-beach-reports',name:'Long Beach report library',type:'reports',url:'https://www.longbeach.gov/health/inspections-and-reporting/inspections/recreational-water-samples/'},
{id:'sfpuc-aquatic',name:'SFPUC · Aquatic Park laboratory samples',type:'sfpuc',url:'https://webapps.sfpuc.org/sapps/beachesandbay.html',fetchUrl:'https://infrastructure.sfwater.org/lims.asmx/getStation'},
{id:'coastkeeper-mission',name:'San Diego Coastkeeper · Mission Bay bacteria',type:'coastkeeper',url:'https://www.sdcoastkeeper.org/science/mission-bay-water-quality-monitoring-program/',fetchUrl:'https://docs.google.com/spreadsheets/d/e/2PACX-1vQSKI7PPXOIH76hWagCSF5A3Sdj0RL84o9rU9yHjRXsvW0HI1U25vlnQ0-wChSaAg/pub?gid=1764044735&single=true&output=csv'},
{id:'coastkeeper-bay',name:'San Diego Coastkeeper · San Diego Bay bacteria',type:'coastkeeper',url:'https://www.sdcoastkeeper.org/san-diego-bay-map/',fetchUrl:'https://docs.google.com/spreadsheets/d/e/2PACX-1vSB8QP4Xen3cN1bBgboDRdYnALnGR4hmiA_BH6QgAfJDDHbQ6mI-R8wo1MLMpE54A/pub?gid=1361705104&single=true&output=csv'}];
const cleanImport=s=>String(s).replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|darr);/g,' ').replace(/&amp;/g,'&').trim();
function importDate(d){return /^\d{4}-\d{2}-\d{2}/.test(d||'')&&Number.isFinite(Date.parse(d))&&Date.parse(d)<=Date.now()+86400000;}
export function parseImport(source,html){
 if(source.type==='riverkeeper'){
  const body=JSON.parse(html);if(!Array.isArray(body.samples)||!Array.isArray(body.locations?.features))throw Error('Riverkeeper response changed');
  const stations=new Map(body.locations.features.map(f=>[String(f.properties?.['Site ID']),f]));const records=[];
  for(const r of body.samples){const site=stations.get(String(r.ID)),date=r['Sample Day'],raw=String(r['Enterococcus Count_desc']??'').trim(),coords=site?.geometry?.coordinates;
   // Sample Day is the date displayed in the publisher's map popup; Sample Date is retained as supplied.
   if(!site||!importDate(date)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^(?:[<>]=?\s*)?\d+(?:\.\d+)?$/.test(raw)||!Array.isArray(coords)||!coords.slice(0,2).every(Number.isFinite))continue;
   const [lng,lat]=coords;if(Math.abs(lat)>90||Math.abs(lng)>180)continue;
   records.push({id:[source.id,r.ID,date].join(':'),station:source.id+':'+r.ID,name:site.properties['Site Name']||String(r.ID),date,sourceSampleDate:r['Sample Date'],parameter:'Enterococcus',raw,unit:'cts/100 mL (publisher wording)',method:'Riverkeeper and partner laboratory samples',lat,lng,source:source.url,contextOnly:true,qualifier:'Date follows publisher map Sample Day. Original Sample Date: '+String(r['Sample Date']||'Not supplied')+'. Original limits retained; no CFU conversion.',waterbody:site.properties.huc10_name||''});
  }
  if(!records.length)throw Error('No validated Riverkeeper samples');
  return {records,notes:'Monthly sampling generally May–October; not a year-round live bacteria feed. Counts and less-than/greater-than limits are preserved as published. Sample Day follows the map popup, while original Sample Date is retained. No club color is assigned without a confirmed rowing-water match. Riverkeeper requests contact about attribution/collaboration for publication or educational reuse: sroback@riverkeeper.org.'};
 }
 if(source.type==='drbc'){
  const table=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)].map(m=>m[0]).find(t=>/Enterococcus/i.test(t)&&/Fecal\s*(?:<[^>]*>\s*)*Coliform/i.test(t));
  if(!table||!html.includes('cfu/100mL'))throw Error('DRBC table or units changed');
  const rows=[...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>[...m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c=>cleanImport(c[1]).replace(/\s+/g,' ').trim()));
  const header=rows.shift(),dates=[2,4].map(i=>coastalDate(header?.[i]?.match(/\d{1,2}\/\d{1,2}\/\d{2,4}/)?.[0]));
  if(!dates.every(d=>d&&importDate(d)))throw Error('DRBC collection dates unavailable');const records=[];
  for(const c of rows){if(c.length!==6||!c[0]||!/^\d+(?:\.\d+)?$/.test(c[1]))continue;const station=DRBC_STATIONS[String(Number(c[1]))];
   for(const [i,parameter,date] of [[2,'Enterococcus',dates[0]],[4,'Fecal coliform',dates[1]]]){const raw=c[i].replaceAll('&lt;','<').replaceAll('&gt;','>');if(!/^(?:ND|(?:[<>]=?\s*)?\d+(?:\.\d+)?(?:\s*QC)?)$/i.test(raw))continue;
    records.push({id:[source.id,c[1],date,parameter].join(':'),station:source.id+':'+c[1],name:c[0]+' · river mile '+c[1],date,parameter,raw,unit:'CFU/100 mL',method:'DRBC Boat Run laboratory sample',lat:station?.Latitude??null,lng:station?.Longitude??null,source:source.url,contextOnly:true,qualifier:'ND means non-detect, not zero. QC flags require review. Published standards apply to averages across samples, not a single-test pass mark.'});
   }
  }
  if(!records.length)throw Error('No validated DRBC samples');return {records,notes:'Monthly seasonal sampling, generally March/April–October. Latest web table imported; historical PDFs remain at the source. Fecal coliform is kept separate from Enterococcus. DRBC standards apply to multi-sample averages and are not applied as single-sample club thresholds.'};
 }
 if(source.type==='orsanco'){
  const body=JSON.parse(html),nodes=Object.values(body.nodes||{}),cover=nodes.find(n=>n.type==='storycover');
  if(!cover?.data?.title?.includes('Ohio River'))throw Error('ORSANCO report format changed');
  const text=nodes.map(n=>cleanImport(n.data?.text||n.data?.caption||'')).join(' '),ended=/Contact Recreation (?:sampling|Season).*?(?:concluded|ended)/i.test(text);
  return {records:[],reports:[{url:source.url,label:'Open the latest Ohio River report and sampling information',kind:'report'}],notes:(ended?'The publisher says the contact-recreation bacteria testing season has ended. ':'Weekly report available; check individual collection dates. ')+'Report cover: '+cleanImport(cover.data.summary||'Date not supplied')+'. Map popups and report tables may describe different periods. Undated popup values and NS/NA entries are not imported as current laboratory samples. Report-update dates are not sample dates. No club color is assigned from this report.'};
 }
 if(source.type==='king'){
  const table=coastalCsv(html),headers=table.shift()||[];
  if(!['Beach','Locator','Date','Sample A','Sample B','Sample C'].every(k=>headers.includes(k)))throw Error('County CSV headers changed');
  const records=[];
  for(const cells of table){const r=Object.fromEntries(headers.map((h,i)=>[h,cells[i]||''])),date=r.Date;
   if(!r.Beach||!r.Locator||!importDate(date)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<'2019-01-01')continue;
   for(const replicate of ['Sample A','Sample B','Sample C']){const raw=r[replicate].trim();
    if(!/^(?:[<>]=?\s*)?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw))continue;
    records.push({id:[source.id,r.Locator,date,r.Time,replicate].join(':'),station:source.id+':'+r.Locator,name:r.Beach+' · '+replicate,date,parameter:'E. coli',raw,unit:'CFU/100 mL (county program documentation)',method:'County swim-beach sample; individual replicate, not 30-day average',lat:null,lng:null,source:source.url,qualifier:'Seasonal monitoring. Beach sample, not a verified rowing-dock match.',contextOnly:true});
   }
  }
  if(!records.length)throw Error('No valid county bacteria samples');
  return {records,notes:'Weekly summer monitoring, generally mid-May through September. Individual A/B/C samples retained; temperature-only visits and blank samples are not bacteria results. Units follow county program documentation. No club colors are set by this source.'};
 }
 if(source.type==='baltimore'){
  const body=JSON.parse(html);if(body.error||!Array.isArray(body.features))throw Error('Baltimore results unavailable');
  const records=[];
  for(const f of body.features){const r=f.attributes||{},date=r.collection_datetime,raw=String(r.bacteria??'').trim(),lat=r.latitude,lng=r.longitude;
   if(!r.site_id_from_site_id||!r.site_name_from_site_id||!importDate(date)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d+(?:\.\d+)?$/.test(raw))continue;
   const located=Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180;
   records.push({id:[source.id,r.site_id_from_site_id,date,r.OBJECTID??raw].join(':'),station:source.id+':'+r.site_id_from_site_id,name:r.site_name_from_site_id,date,parameter:'Enterococcus',raw,unit:r.bacteria_units||'MPN/100 mL (program documentation; endpoint omits units)',method:'Blue Water Baltimore laboratory sample; consult original program for QA',lat:located?lat:null,lng:located?lng:null,source:source.url,qualifier:'Current-year data provisional. Endpoint may omit less-than reporting qualifiers; not eligible for a club color.',contextOnly:true});
  }
  if(!records.length)throw Error('No valid Baltimore bacteria samples');
  return {records,notes:'Latest available observations (up to 2,000 per check), not the complete archive. Tidal sampling generally weekly/biweekly April to mid-November; other stations differ. Current-year data are provisional. Units follow https://baltimorewaterwatch.org/fecal-bacteria when absent from the endpoint. Reporting qualifiers need confirmation; no club colors are set.'};
 }
 if(source.type==='orange'){
  const map=embeddedMapJson(html);if(!Array.isArray(map.places)||map.places.length<10)throw Error('County station format changed');
  const advisories=map.places.map(p=>{const label=(p.categories||[]).map(c=>c.name).join('; '),lat=Number(p.location?.lat),lng=Number(p.location?.lng);
   const tone=/^Green - .*meet state health standards/.test(label)?'green':/^Yellow - .*exceed state health standards/.test(label)?'amber':/^Red - /i.test(label)?'red':'unknown';
   return {station:String(p.id),name:cleanImport(p.title),lat,lng,tone,label,source:source.url};
  }).filter(p=>p.station&&p.name&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180);
  if(!advisories.length)throw Error('No valid county stations');
  return {records:[],advisories,notes:'Current official station statuses, not new laboratory samples. County yellow warnings display amber; closures display red. Sample dates and numeric results are not provided by this map. Only explicitly matched stations affect clubs.'};
 }
 if(source.type==='miami'){
  const table=coastalCsv(html),header=table.findIndex(r=>r[1]?.trim()==='Sample Site');
  if(header<0||!html.includes('MPN/100 mL'))throw Error('Miami spreadsheet format or units changed');
  const dates=table[header].map(coastalDate),records=[];
  for(const cells of table.slice(header+1)){const name=cells[1]?.trim();if(!name)continue;
   for(let i=2;i<dates.length;i++){const date=dates[i],raw=cells[i]?.trim();if(!date||!importDate(date)||!raw||!/^(?:[<>]=?\s*)?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw))continue;
    records.push({id:[source.id,name,date].join(':'),station:name,name,date,parameter:'Enterococci',raw,unit:'MPN/100 mL',method:'Miami Waterkeeper published laboratory result',lat:null,lng:null,source:source.url,contextOnly:!!source.contextOnly,qualifier:source.contextOnly?'Station sample; rowing-dock match not confirmed.':''});
   }
  }
  if(!records.length)throw Error('No valid Miami samples');
  return {records:[...new Map(records.map(r=>[r.id,r])).values()],notes:source.contextOnly?'Weekly monitoring with retests after high results. Original MPN values and station-specific dates retained. No verified rowing-dock match; this source does not set club colors.':'Weekly measured enterococci. Original MPN units retained, never converted to CFU. Explicit rowing-area matches use the publisher’s below-70 / above-70 comparison; exact boundary or qualified values do not produce green. Collection date determines freshness.'};
 }
 if(source.type==='coastkeeper'){
  const table=coastalCsv(html),headers=table.shift()||[];
  if(!['Station','Sample Date','Parameter','Unit','Result','Latitude','Longitude'].every(k=>headers.includes(k)))throw Error('Coastkeeper CSV headers changed');
  const records=[];
  for(const cells of table){const r=Object.fromEntries(headers.map((h,i)=>[h,cells[i]||'']));if(!['E. coli','Enterococci'].includes(r.Parameter))continue;
   const date=coastalDate(r['Sample Date']),lat=Number(r.Latitude),lng=Number(r.Longitude),raw=r.Result.trim();
   if(!date||!importDate(date)||!r.Station||!r.Latitude||!r.Longitude||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||r.Unit!=='MPN/100mL'||!/^(?:ND|(?:[<>]=?\s*)?\d+(?:\.\d+)?)$/i.test(raw))continue;
   records.push({id:[source.id,r.Station,date,r.Parameter,r['Lab ID']||r['Lab Sample ID']||'',raw].join(':'),station:source.id+':'+r.Station,name:r.Station,date,parameter:r.Parameter,raw,unit:'MPN/100 mL',method:r.Method||'Not supplied',lat,lng,source:source.url,reportingLimit:r.RL||null,qualifier:r['Sample Notes & Data Qualifiers']||r['QA Sample Notes']||'',waterbody:source.id==='coastkeeper-mission'?'Mission Bay':'San Diego Bay'});
  }
  if(!records.length)throw Error('No validated bacteria rows');return {records,notes:'Publisher-linked laboratory CSV. Original MPN values and reporting limits retained. ND is not zero. Regional evidence only; no automatic club color. Collection dates, not refresh dates, determine age.'};
 }
 if(source.type==='sfpuc'){
  const body=html.match(/<string[^>]*>([\s\S]*?)<\/string>/)?.[1];if(!body)throw Error('SFPUC response changed');
  const rows=JSON.parse(body.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')),records=[];
  for(const r of rows){const date=coastalDate(r.sample_date);if(r.stationid!=='4613'||!date||!importDate(date))continue;
   for(const [field,parameter] of [['ENTERO','Enterococci'],['COLI_FECAL','Fecal coliform'],['COLI_TOTAL','Total coliform']]){const raw=String(r[field]??'').trim();if(!/^(?:[<>]\s*)?\d+(?:\.\d+)?$/.test(raw))continue;records.push({id:[source.id,r.source,date,field].join(':'),station:source.id+':'+r.source,name:r.stationname+' · '+r.source,date,parameter,raw,unit:'Unit not supplied by this endpoint',method:'SFPUC laboratory · consult original report for method and units',lat:37.8076,lng:-122.4221,source:source.url});}
  }
  if(!records.length)throw Error('No validated SFPUC samples');return {records,notes:'Official SFPUC laboratory records at Aquatic Park. Less-than qualifiers retained. API does not declare result units; no units are assumed and these records do not set club colors.'};
 }

 if(source.type==='portland'){
  const location=html.match(/portlandmaps\.com\/embed\/\?x=([-\d.]+)&amp;y=([-\d.]+)/);let lat=null,lng=null;
  if(location){lng=Number(location[1])/6378137*180/Math.PI;lat=(2*Math.atan(Math.exp(Number(location[2])/6378137))-Math.PI/2)*180/Math.PI;}
  const name=cleanImport(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||source.name).split('|')[0].trim();
  const records=[];for(const m of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)){const date=m[1].match(/datetime="(\d{4}-\d{2}-\d{2})"/)?.[1],cells=[...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(x=>cleanImport(x[1]));if(!importDate(date)||cells.length!==2)continue;const raw=cells[1].replace(/[↑↓]/g,'').trim();if(!/^(?:\d+(?:\.\d+)?|ND|[<>]\s*\d+(?:\.\d+)?)$/i.test(raw))continue;records.push({id:source.id+':'+date,station:source.id,name,date,parameter:'E. coli',raw,unit:'organisms/100 mL (source wording)',method:'Not supplied',lat,lng,source:source.url});}
  if(!records.length)throw Error('No validated sample rows found; source format may have changed');return {name,records,notes:'Official city results. Units retained as published; not assumed to be CFU. Station position from the city’s embedded map.'};
 }
 if(source.type==='nyc'){
  const sites=[];for(const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)){const payload=JSON.parse(m[1]);for(const obj of payload.matchAll(/\{[^{}]*"latestEnterococcusRaw"[^{}]*\}/g)){try{sites.push(JSON.parse(obj[0]));}catch{}}}
  const records=[];for(const s of sites){const raw=String(s.latestEnterococcusRaw??'').trim();if(!s.id||!s.name||!importDate(s.latestSampledAt)||!Number.isFinite(s.latitude)||!Number.isFinite(s.longitude)||Math.abs(s.latitude)>90||Math.abs(s.longitude)>180||! /^(?:[<>]=?\s*)?\d+(?:\.\d+)?$/.test(raw))continue;records.push({id:source.id+':'+s.id+':'+s.latestSampledAt,station:s.id,name:s.displayName||s.name,date:s.latestSampledAt.slice(0,10),parameter:'Enterococci',raw,unit:'MPN/100 mL',method:'See original program record',lat:s.latitude,lng:s.longitude,source:source.url,waterbody:s.waterbody});}
  const unique=[...new Map(records.map(r=>[r.id,r])).values()];if(!unique.length)throw Error('No validated station records found; source format may have changed');return {records:unique,notes:'Independent community-data project. Latest measured samples only; modeled estimates and source colors are not imported. MPN is not converted to CFU.'};
 }
 if(source.type==='reports'){
  const urls=[...html.matchAll(/href="([^"]*recreational-water-samples\/20\d{2}\/[^"?#]+)"/gi)].map(m=>new URL(m[1].replaceAll('&amp;','&'),source.url).href).filter(u=>new URL(u).hostname==='www.longbeach.gov'||new URL(u).hostname==='longbeach.gov');
  const reports=[...new Set(urls)].map(url=>({url,label:decodeURIComponent(url.split('/').slice(-2).join(' · ')).replaceAll('-',' ')}));if(!reports.length)throw Error('Report links unavailable');return {records:[],reports:reports.slice(0,48),notes:'Official PDF report links only. Numeric extraction is not connected; reports do not set club status.'};
 }
 throw Error('Unsupported adapter');
}
const importInflight=new Map();
export async function refreshImport(db,source,fetcher=fetch,now=Date.now()){
 const oldRow=await db.prepare('SELECT data FROM records WHERE kind = ? AND id = ?').bind('publicImports',source.id).first();const old=oldRow?JSON.parse(oldRow.data):null;
 if(old&&now-Date.parse(old.checkedAt)<(old.state==='ok'?5*3600000:30*60000))return old;
 if(importInflight.has(source.id))return importInflight.get(source.id);
 const job=(async()=>{const checkedAt=new Date(now).toISOString();let record;
 try{const r=await fetcher(source.fetchUrl||source.url,{signal:AbortSignal.timeout(18000),...(source.type==='sfpuc'?{method:'POST',body:'stationId=4613',headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/xml'}}:{headers:{...(source.publicReadKey?{apikey:source.publicReadKey}:{}),accept:['coastkeeper','miami','king'].includes(source.type)?'text/csv':['baltimore','riverkeeper','orsanco'].includes(source.type)?'application/json':'text/html'}})});if(!r.ok)throw Error('Source returned HTTP '+r.status);let html=await r.text();if(source.type==='riverkeeper'){const loc=await fetcher(source.locationUrl,{signal:AbortSignal.timeout(18000)});if(!loc.ok)throw Error('Riverkeeper locations unavailable');html=JSON.stringify({samples:JSON.parse(html),locations:await loc.json()});}if(html.length>4000000)throw Error('Source response too large');const parsed=parseImport(source,html);parsed.records=[...new Map([...(old?.records||[]),...parsed.records].map(r=>[r.id,r])).values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10000);record={...source,...parsed,state:'ok',checkedAt,lastSuccessAt:checkedAt,error:null};}
 catch(e){record={...source,...old,state:'error',checkedAt,lastSuccessAt:old?.lastSuccessAt||null,records:old?.records||[],error:String(e.message).slice(0,180)};}
 await db.prepare('INSERT INTO records (kind,id,data) VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('publicImports',source.id,JSON.stringify(record)).run();return record;
 })();importInflight.set(source.id,job);try{return await job;}finally{importInflight.delete(source.id);}
}
export async function importsApi(request,env){
 const url=new URL(request.url);if(url.pathname!=='/api/public-sources')return null;
 if(request.method!=='GET')return Response.json({error:'Read-only endpoint'},{status:405});
 if(!env.DB)return Response.json({error:'Persistent cache unavailable'},{status:503});
 const id=url.searchParams.get('source');if(id&&!IMPORT_SOURCES.some(s=>s.id===id))return Response.json({error:'Unknown source'},{status:400});
 // Read-through public cache: callers cannot submit values, URLs, or bypass the refresh interval.
 const sources=await Promise.all(IMPORT_SOURCES.filter(s=>!id||s.id===id).map(s=>refreshImport(env.DB,s)));
 return Response.json({sources,policy:'Explicit city-station matches may set a labeled public-station color from recent samples. Other records remain context only.',refreshHours:5},{headers:{'cache-control':'no-store'}});
}

function coastalDate(raw){
 const s=String(raw||'').trim(),months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];let y,m,d;
 let a=s.match(/^(\d{1,2})\/([A-Za-z]{3})\/(\d{4})$/);
 if(a){d=+a[1];m=months.indexOf(a[2])+1;y=+a[3];}else{a=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);if(!a)return null;m=+a[1];d=+a[2];y=+a[3];if(y<100)y+=2000;}
 const t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d?t.toISOString().slice(0,10):null;
}
function coastalCsv(text){
 const rows=[];let row=[],field='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===','||c==='\n')){row.push(field.replace(/\r$/,''));field='';if(c==='\n'){rows.push(row);row=[];}}else field+=c;}
 if(quoted)throw Error('Incomplete CSV');if(field||row.length){row.push(field.replace(/\r$/,''));rows.push(row);}return rows;
}
