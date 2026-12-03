export const BA_PAGE='https://ga.water.usgs.gov/bacteria/';
export const BA_FEED='https://waterservices.usgs.gov/nwis/iv/?format=json&sites=02335000,02335880,02336000&parameterCd=99407&siteStatus=all';
export const BA_STATIONS=[{id:'02335000',name:'Medlock Bridge'},{id:'02335880',name:'Powers Ferry'},{id:'02336000',name:'Paces Ferry'}];
export function parseBacteriaSamples(html,now=Date.now()){
 const rows=BA_STATIONS.map(s=>{
 // Extract literal assignments only. Never evaluate remote scripts.
 const start=html.indexOf('localeCompare("'+s.id+'")===0)');if(start<0)throw Error('Sample page format changed');
 const block=html.slice(start).split('}else')[0];
 const get=k=>block.match(new RegExp('SiteEcoliSample'+k+'\\s*=\\s*"([^"\\r\\n]+)"'))?.[1];
 const date=get('Date'),time=get('Time'),raw=get('');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!Number.isFinite(Date.parse(date))||Date.parse(date)>now+86400000||!/^\d{1,2}:\d{2}:\d{2} [ap]m$/.test(time||'')||! /^(?:[<>]=?\s*)?\d+(?:\.\d+)?$/.test(raw||''))throw Error('Sample fields missing or invalid');
 return {...s,tested:{raw,date,time,timeZone:'America/New_York',unit:'colonies/100 mL (source wording)',source:BA_PAGE,method:'Method not supplied on the summary page'}};
 });return rows;
}
export function parseBacteriaEstimates(data,now=Date.now()){
 if(!Array.isArray(data?.value?.timeSeries))throw Error('Estimate feed format changed');
 return BA_STATIONS.map(s=>{
 const ts=data.value.timeSeries.find(t=>t.sourceInfo?.siteCode?.[0]?.value===s.id&&t.variable?.variableCode?.some(c=>c.value==='99407'));
 const group=desc=>ts?.values?.find(g=>g.method?.some(m=>m.methodDescription===desc));
 const latest=g=>(g?.value||[]).slice().sort((a,b)=>Date.parse(b.dateTime)-Date.parse(a.dateTime))[0];
 const good=r=>r&&r.value!==null&&r.value!==undefined&&String(r.value).trim()!==''&&Number.isFinite(Number(r.value))&&Number(r.value)>=0&&Number.isFinite(Date.parse(r.dateTime))&&Date.parse(r.dateTime)<=now+300000&&now-Date.parse(r.dateTime)<=6*3600000&&!r.qualifiers?.some(q=>['Dry','Ice','Eqp'].includes(q));
 const central=latest(group('[E. coli]')),bound=desc=>{const r=latest(group(desc));return good(r)&&r.dateTime===central?.dateTime?Number(r.value):null;};
 return {id:s.id,estimate:{value:good(central)?Number(central.value):null,time:central?.dateTime||null,lower:good(central)?bound('[Lower 95% Prediction Interval]'):null,upper:good(central)?bound('[Upper 95% Prediction Interval]'):null,qualifiers:central?.qualifiers||[],unit:'colonies/100 mL',source:BA_FEED,reason:good(central)?null:'No current usable estimate. Missing or more than 6 hours old.'}};
 });
}
let bacteriaJob;
export async function refreshBacteriaAlert(db){
 if(bacteriaJob)return bacteriaJob;
 bacteriaJob=(async()=>{
 const row=await db.prepare('SELECT data FROM records WHERE kind = ? AND id = ?').bind('bacteriaAlert','chattahoochee').first(),old=row?JSON.parse(row.data):null,now=Date.now();
 if(old&&now-Date.parse(old.checkedAt)<15*60000)return old;
 const read=async(url,json)=>{const r=await fetch(url,{signal:AbortSignal.timeout(18000),headers:{Accept:json?'application/json':'text/html','User-Agent':'RowersForWater (https://rowersforwater.org)'}});if(!r.ok)throw Error('USGS returned '+r.status);return json?r.json():r.text();};
 const [sample,estimate]=await Promise.allSettled([read(BA_PAGE,false).then(x=>parseBacteriaSamples(x,now)),read(BA_FEED,true).then(x=>parseBacteriaEstimates(x,now))]);
 const checkedAt=new Date(now).toISOString();
 const result={checkedAt,sampleState:sample.status==='fulfilled'?'ok':'error',estimateState:estimate.status==='fulfilled'?'ok':'error',sampleLastSuccess:sample.status==='fulfilled'?checkedAt:old?.sampleLastSuccess||null,estimateLastSuccess:estimate.status==='fulfilled'?checkedAt:old?.estimateLastSuccess||null,stations:BA_STATIONS.map(s=>({...s,tested:sample.status==='fulfilled'?sample.value.find(x=>x.id===s.id)?.tested:old?.stations?.find(x=>x.id===s.id)?.tested||null,estimate:estimate.status==='fulfilled'?estimate.value.find(x=>x.id===s.id)?.estimate:{value:null,time:null,reason:'Estimate feed unavailable'}})),policy:'Regional station readings. Explicit river matches may use recent measured tests for a labeled public-station color; model estimates never set a club flag.'};
 await db.prepare('INSERT INTO records (kind,id,data) VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('bacteriaAlert','chattahoochee',JSON.stringify(result)).run();return result;
 })();try{return await bacteriaJob;}finally{bacteriaJob=null;}
}
export async function bacteriaAlertApi(request,env){
 if(new URL(request.url).pathname!=='/api/bacteria-alert')return null;
 if(request.method!=='GET')return Response.json({error:'Read only'},{status:405});
 if(!env.DB)return Response.json({error:'Storage unavailable'},{status:503});
 try{return Response.json(await refreshBacteriaAlert(env.DB),{headers:{'cache-control':'no-store'}});}catch{return Response.json({error:'BacteriaALERT unavailable'},{status:502});}
}
