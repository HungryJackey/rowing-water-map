// NOAA precipitation is an estimate, not a dock gauge or a water safety test.
export const NOAA_QPE='https://mapservices.weather.noaa.gov/raster/rest/services/obs/mrms_qpe/ImageServer';
const weatherMemory=new Map();
async function weatherFetch(url,ttl=900000){
 const hit=weatherMemory.get(url);if(hit&&hit.until>Date.now())return hit.data;
 const r=await fetch(url,{headers:{Accept:'application/geo+json, application/json','User-Agent':'RowersForWater (https://rowersforwater.org)'},signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Weather source unavailable ('+r.status+')');const data=await r.json();if(data.error)throw Error('Weather source unavailable');
 if(weatherMemory.size>2000)weatherMemory.clear();weatherMemory.set(url,{data,until:Date.now()+ttl});return data;
}
// getSamples returns raw MRMS millimeters, unlike the styled map legend.
// NOAA product units: https://www.nssl.noaa.gov/projects/mrms/operational/tables.php
export function noaaSample(data,hours,now=Date.now()){
 const s=data.samples?.find(s=>s.attributes?.idp_subset?.endsWith('_QPE_'+hours+'H'));
 const raw=s?.value,t=s?.attributes?.idp_validendtime,n=typeof raw==='number'||typeof raw==='string'&&raw.trim()!==''?Number(raw):NaN;
 return {value:Number.isFinite(n)&&n>=0&&Number.isFinite(t)&&t<=now+300000&&now-t<=3*3600000?n/25.4:null,time:Number.isFinite(t)?new Date(t).toISOString():null};
}
// Difference cumulative totals only when they describe the same ending instant.
export function rainHistory(a,b,c){
 const difference=(long,short)=>Number.isFinite(long?.value)&&Number.isFinite(short?.value)&&Number.isFinite(Date.parse(long.time))&&Date.parse(long.time)===Date.parse(short.time)&&long.value>=short.value?long.value-short.value:null;
 return [{label:'72–48 h',value:difference(c,b)},{label:'48–24 h',value:difference(b,a)},{label:'Past 24 h',value:Number.isFinite(a?.value)?a.value:null}];
}
export async function rainData(lat,lng){
 const region=lat>50?'alaska':lat>=18&&lat<=23&&lng<-150?'hawaii':lat>=17&&lat<=20&&lng>-69&&lng<-64?'carib':'conus';
 const rows=await Promise.allSettled([24,48,72].map(async hours=>{
 const q=new URLSearchParams({f:'json',geometry:JSON.stringify({x:lng,y:lat,spatialReference:{wkid:4326}}),geometryType:'esriGeometryPoint',mosaicRule:JSON.stringify({where:"idp_subset = '"+region+"_QPE_"+hours+"H'"}),returnFirstValueOnly:'true',outFields:'idp_validendtime,idp_subset'});
 return noaaSample(await weatherFetch(NOAA_QPE+'/getSamples?'+q),hours);
 }));
 const c=rows[2].status==='fulfilled'?rows[2].value:{value:null,time:null};
 const a=rows[0].status==='fulfilled'?rows[0].value:{value:null,time:null},b=rows[1].status==='fulfilled'?rows[1].value:{value:null,time:null};
 return {history:rainHistory(a,b,c),rain72:c.value,time72:c.time,rain24:a.value,rain48:b.value,time:a.time,time48:b.time,redUntil:a.value>=1?new Date(Date.parse(a.time)+48*3600000).toISOString():null,source:NOAA_QPE,note:'NOAA MRMS radar estimate in inches, approximately 1 km resolution. Not a dock rain gauge. Readings older than 3 hours are No data.'};
}
export function todayPeriods(data,zone,now=Date.now()){
 const day=t=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
 if(!Number.isFinite(Date.parse(data.properties?.updateTime))||now-Date.parse(data.properties.updateTime)>86400000)return [];
 return (data.properties?.periods||[]).filter(p=>Date.parse(p.endTime)>now&&(day(p.startTime)===day(now)||Date.parse(p.startTime)<=now)).map(p=>({name:p.name,start:p.startTime,end:p.endTime,temperature:p.temperature,temperatureUnit:p.temperatureUnit,wind:p.windSpeed,windDirection:p.windDirection,summary:p.shortForecast,detail:p.detailedForecast,rainChance:p.probabilityOfPrecipitation?.value??null}));
}
// NWS quantitative precipitation is liquid equivalent, including snow.
export function precipitationDays(data,zone,now=Date.now(),includeToday=false){
 const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}),day=t=>fmt.format(new Date(t)),today=day(now),groups=new Map();
 // US NWS time zones use whole-hour offsets. Walking UTC hours preserves DST days.
 for(let t=Math.floor(now/3600000)*3600000;t<now+8*86400000;t+=3600000){const key=day(t);if(key===today&&!includeToday)continue;const g=groups.get(key)||{date:key,start:Math.max(t,now),end:t};g.end=t+3600000;groups.set(key,g);}
 const updated=Date.parse(data?.properties?.updateTime),q=data?.properties?.quantitativePrecipitation;
 const valid=Number.isFinite(updated)&&updated<=now+300000&&now-updated<=86400000&&q?.uom==='wmoUnit:mm';
 const intervals=valid?(q.values||[]).map(v=>{const [start,duration]=String(v.validTime).split('/'),m=/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(duration||''),a=Date.parse(start),length=m?(Number(m[1]||0)*86400+Number(m[2]||0)*3600+Number(m[3]||0)*60+Number(m[4]||0))*1000:0;return {a,b:a+length,value:v.value};}).filter(v=>Number.isFinite(v.a)&&v.b>v.a&&Number.isFinite(v.value)&&v.value>=0).sort((a,b)=>a.a-b.a):[];
 return [...groups.values()].slice(0,includeToday?6:5).map(g=>{let cursor=g.start,total=0,complete=true;for(const v of intervals){if(v.b<=g.start||v.a>=g.end)continue;const a=Math.max(v.a,g.start),b=Math.min(v.b,g.end);if(a!==cursor){complete=false;break;}total+=v.value*(b-a)/(v.b-v.a);cursor=b;}return {start:g.start,end:g.end,date:g.date,isToday:g.date===today,label:new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short'}).format(new Date(g.start)),inches:complete&&cursor===g.end?total/25.4:null};});
}
// A narrow weather indicator, not a rowing safety decision or national standard.
export function lightWeatherDays(data,days,alerts,now=Date.now()){
 const fresh=Number.isFinite(Date.parse(data?.properties?.updateTime))&&now-Date.parse(data.properties.updateTime)<=86400000&&Date.parse(data.properties.updateTime)<=now+300000;
 const clearAlerts=Array.isArray(alerts?.features)&&alerts.features.length===0;
 function covered(field,start,end,accept){
  let cursor=start,max=-Infinity;
  const rows=(field?.values||[]).map(v=>{const [a,d]=String(v.validTime).split('/'),m=/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(d||'');const t=Date.parse(a),ms=m?(+(m[1]||0)*86400+ +(m[2]||0)*3600+ +(m[3]||0)*60+ +(m[4]||0))*1000:0;return {start:t,end:t+ms,value:v.value};}).filter(v=>v.end>start&&v.start<end).sort((a,b)=>a.start-b.start);
  for(const r of rows){const a=Math.max(start,r.start),b=Math.min(end,r.end);if(a!==cursor||!accept(r.value))return null;cursor=b;if(typeof r.value==='number')max=Math.max(max,r.value);}
  return cursor===end?(max===-Infinity?0:max):null;
 }
 return days.map(day=>{
  const p=data?.properties,validWind=v=>Number.isFinite(v)&&v>=0;
  const wind=fresh&&p?.windSpeed?.uom==='wmoUnit:km_h-1'?covered(p.windSpeed,day.start,day.end,validWind):null;
  const gust=fresh&&p?.windGust?.uom==='wmoUnit:km_h-1'?covered(p.windGust,day.start,day.end,validWind):null;
  const temp=fresh&&p?.temperature?.uom==='wmoUnit:degC'?covered(p.temperature,day.start,day.end,v=>Number.isFinite(v)):null;
  const clear=fresh?covered(p?.weather,day.start,day.end,v=>Array.isArray(v)&&v.every(w=>w.weather==='none')):null;
  const reasons=[];
  if(!Number.isFinite(day.inches))reasons.push('Rain forecast unavailable');else if(day.inches>0)reasons.push('Precipitation expected');
  if(wind===null)reasons.push('Wind data incomplete');else if(wind/1.609344>7)reasons.push('Wind above 7 mph');
  if(gust===null)reasons.push('Gust data incomplete');else if(gust/1.609344>7)reasons.push('Gusts above 7 mph');
  if(!Array.isArray(alerts?.features))reasons.push('Alert check unavailable');else if(!clearAlerts)reasons.push('Active local weather alert');
  if(clear===null)reasons.push('Weather hazards or incomplete weather data');
  return {...day,temperatureHighF:temp===null?null:temp*9/5+32,windMaxMph:wind===null?null:wind/1.609344,gustMaxMph:gust===null?null:gust/1.609344,checkReasons:reasons,lightWeather:reasons.length===0};
 });
}
export async function dailyWeather(lat,lng){
 const point=await weatherFetch('https://api.weather.gov/points/'+lat.toFixed(4)+','+lng.toFixed(4),86400000),url=point.properties?.forecast;
 if(!url||new URL(url).origin!=='https://api.weather.gov')throw Error('No NWS land forecast at this location');
 const zone=point.properties.timeZone||'UTC',gridUrl=point.properties.forecastGridData;
 const [forecast,grid,alerts]=await Promise.allSettled([weatherFetch(url,3600000),gridUrl&&new URL(gridUrl).origin==='https://api.weather.gov'?weatherFetch(gridUrl,3600000):Promise.reject(Error('No grid forecast')),weatherFetch('https://api.weather.gov/alerts/active?point='+lat.toFixed(4)+','+lng.toFixed(4),300000)]);
 const d=forecast.status==='fulfilled'?forecast.value:null,g=grid.status==='fulfilled'?grid.value:null;
 return {periods:d?todayPeriods(d,zone):[],timeZone:zone,updatedAt:d?.properties?.updateTime,source:url,precipitationDays:lightWeatherDays(g,precipitationDays(g,zone,Date.now(),true),alerts.status==='fulfilled'?alerts.value:null),precipitationSource:g?gridUrl:null,precipitationUpdatedAt:g?.properties?.updateTime};
}
export function weatherCaution(rain,forecast,now=Date.now()){
 if(Date.parse(rain?.redUntil)>now)return 'Heavy rain: the map’s 48-hour rain warning is active. Check with your club before rowing.';
 if(rain?.rain24>=.5)return 'Recent rain: runoff may carry pollution into the water. Check local guidance before rowing.';
 if(rain?.rain24>0)return 'Rain recorded in the last 24 hours. Check for runoff and local alerts.';
 if(forecast?.periods?.some(p=>/rain|shower|thunderstorm/i.test(p.summary||'')))return 'Rain is forecast today. Watch for changing weather and check local alerts.';
 return null;
}
const weatherJobs=new Map();
export async function clubWeatherSnapshot(db,club){
 if(weatherJobs.has(club.id))return weatherJobs.get(club.id);
 const job=(async()=>{
 const oldRow=await db.prepare('SELECT data FROM records WHERE kind = ? AND id = ?').bind('weatherSnapshots',club.id).first(),old=oldRow?JSON.parse(oldRow.data):null,now=Date.now();
 const same=old&&old.lat===club.lat&&old.lng===club.lng;
 if(same&&old.schemaVersion===7&&now-Date.parse(old.checkedAt)<900000)return old;
 const [r,f]=await Promise.allSettled([rainData(club.lat,club.lng),dailyWeather(club.lat,club.lng)]);
 const rain=r.status==='fulfilled'?r.value:{rain24:null,rain48:null,time:null,source:NOAA_QPE};
 if(same&&Date.parse(old.rain?.redUntil)>now&&(!rain.redUntil||Date.parse(old.rain.redUntil)>Date.parse(rain.redUntil)))rain.redUntil=old.rain.redUntil;
 const forecast=f.status==='fulfilled'?f.value:null;
 const record={schemaVersion:7,clubId:club.id,lat:club.lat,lng:club.lng,checkedAt:new Date(now).toISOString(),rain,forecast,caution:weatherCaution(rain,forecast,now),errors:[...(r.status==='rejected'?['Rainfall unavailable']:[]),...(f.status==='rejected'?['Today’s forecast unavailable']:[])]};
 await db.prepare('INSERT INTO records (kind,id,data) VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('weatherSnapshots',club.id,JSON.stringify(record)).run();return record;
 })();weatherJobs.set(club.id,job);try{return await job;}finally{weatherJobs.delete(club.id);}
}
export async function clubWeatherApi(request,env,base){
 const u=new URL(request.url);if(!['/api/club-weather','/api/weather-refresh'].includes(u.pathname))return null;
 if(request.method!=='GET')return Response.json({error:'Read only'},{status:405});
 if(!env.DB)return Response.json({error:'Weather storage unavailable'},{status:503});
 try{
 const extra=await env.DB.prepare('SELECT data FROM records WHERE kind = ?').bind('clubs').all();const clubs=new Map(base.map(c=>[c.id,c]));for(const r of extra.results||[]){const c=JSON.parse(r.data);clubs.set(c.id,c);}
 if(u.pathname==='/api/club-weather'){
 const c=clubs.get(u.searchParams.get('club'));if(!c||c.deleted)return Response.json({error:'Club not found'},{status:404});
 return Response.json(await clubWeatherSnapshot(env.DB,c),{headers:{'cache-control':'no-store'}});
 }
 // Refresh only known clubs whose weather has been opened. No arbitrary URL or data writes.
 const rows=await env.DB.prepare('SELECT id FROM records WHERE kind = ?').bind('weatherSnapshots').all();const ids=(rows.results||[]).map(r=>r.id).sort();
 const offset=Number(u.searchParams.get('offset')||0);if(!Number.isSafeInteger(offset)||offset<0)throw Error('Invalid offset');
 const batch=ids.slice(offset,offset+5),results=await Promise.allSettled(batch.map(id=>{const c=clubs.get(id);return c&&!c.deleted?clubWeatherSnapshot(env.DB,c):null;}));
 return Response.json({updated:results.filter(r=>r.status==='fulfilled'&&r.value).length,failed:results.filter(r=>r.status==='rejected').length,total:ids.length,nextOffset:offset+5<ids.length?offset+5:null},{headers:{'cache-control':'no-store'}});
 }catch{return Response.json({error:'Weather unavailable'},{status:502});}
}
