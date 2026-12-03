export const CSO_PROVIDERS={mwra:{name:'MWRA overflow notifications',url:'https://www.mwra.com/harbor/html/cso_reporting.htm'},cambridge:{name:'Cambridge overflow notifications',url:'https://www.cambridgema.gov/departments/publicworks/combinedseweroverflowreporting'}};
const csoCache=new Map();
const cleanCso=s=>s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
export function classifySource(type,input){
 if(!['rainfall','cso','document'].includes(type))throw Error('Choose a source type.');
 const u=new URL(input);if(u.protocol!=='https:'||u.username||u.password)throw Error('Use a public HTTPS link without credentials.');
 const host=u.hostname.toLowerCase(),path=u.pathname.toLowerCase().replace(/\/$/,'');
 if(type==='rainfall'&&['open-meteo.com','www.open-meteo.com','api.open-meteo.com'].includes(host)&&['','/en/docs','/v1/forecast'].includes(path))return {type,provider:'open-meteo',url:'https://open-meteo.com/en/docs',name:'Open-Meteo rainfall at your dock',supported:true};
 for(const [id,p] of Object.entries(CSO_PROVIDERS)){const v=new URL(p.url);if(type==='cso'&&host===v.hostname&&path===v.pathname.toLowerCase())return {type,provider:id,url:p.url,name:p.name,supported:true};}
 return {type,provider:null,url:u.href,name:type==='document'?'Document source':'Unsupported source',supported:false};
}
export function parseCsoPage(provider,html){
 let events=[];
 if(provider==='mwra'){
  if(!html.includes('Discharge Details')||!html.includes('CSO Number:'))throw Error('MWRA page format changed; incident data could not be verified.');
  const chunks=html.split(/<div class="views-row">/).slice(1).filter(s=>s.includes('CSO Number:')&&s.includes('Start Time:'));
  events=chunks.map(s=>{const t=cleanCso(s),get=(a,b)=>t.split(a)[1]?.split(b)[0]?.trim()||'';const times=[...s.matchAll(/<time[^>]*datetime="([^"]+)"/g)].map(m=>m[1]);const start=times[0]&&Number.isFinite(Date.parse(times[0]))?new Date(times[0]).toISOString():null;const end=times[1]&&Number.isFinite(Date.parse(times[1]))?new Date(times[1]).toISOString():null;return {outfall:get('CSO Number:','Start Time:'),area:get('Potentially Affected Area:','Volume (million gallons):'),start,end,reportedDate:start,displayStart:get('Start Time:','Stop Time:'),displayEnd:get('Stop Time:','Duration:'),state:/no activation occurred|retract/i.test(t)?'Retracted':'Preliminary',timingValid:!!start&&(!end||Date.parse(end)>=Date.parse(start))};});
 }else if(provider==='cambridge'){
  if(!html.includes('CSO Number')||!html.includes('Start Time'))throw Error('Cambridge page format changed; incident data could not be verified.');
  for(const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
   const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>cleanCso(m[1]));if(cells.length<6||!/^\d{2}\.\d{2}\.\d{4}/.test(cells[0])||!/^CAM\d/.test(cells[1]))continue;
   const [month,day,year]=cells[0].slice(0,10).split('.');events.push({outfall:cells[1],area:cells[2]+' · '+cells[3],reportedDate:`${year}-${month}-${day}`,start:null,end:null,displayStart:cells[0]+' '+cells[4],displayEnd:cells[5],state:/retraction/i.test(row[1])?'Retracted':/revised|\brev\b/i.test(row[1])?'Revised':'Preliminary',timingValid:false});
  }
 }else throw Error('Unknown CSO provider');
 if(!events.length)throw Error('No parseable incident records; not evidence of no overflows.');
 return events.slice(0,150);
}
export async function csoFeed(provider){
 const p=CSO_PROVIDERS[provider];if(!p)throw Error('Unsupported provider');const cached=csoCache.get(provider);if(cached&&Date.now()-cached.at<300000)return cached.data;
 const r=await fetch(p.url,{signal:AbortSignal.timeout(18000),redirect:'manual'});if(!r.ok)throw Error('Official source returned '+r.status);const html=await r.text();if(html.length>3000000)throw Error('Source page too large');
 const data={provider,name:p.name,url:p.url,checkedAt:new Date().toISOString(),events:parseCsoPage(provider,html),notice:'Provider-wide reports; not filtered to your dock. Official preliminary reports. Listed events may be revised or retracted. No listed event does not establish safe water. Dock/upstream impact has not been verified; these reports do not automatically set the club color.'};csoCache.set(provider,{at:Date.now(),data});return data;
}
export async function sourceLinkAction(request,db,club,d){
 const response=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'private, no-store'}});
 const rows=async()=> (await db.prepare('SELECT data FROM records WHERE kind=?').bind('sourceLinks').all()).results.map(r=>JSON.parse(r.data)).filter(r=>r.clubId===club.id);
 if(request.method==='GET')return response({links:await rows(),docling:{connected:false,message:'Docling is not configured. Documents are not interpreted automatically.'}});
 if(request.method!=='POST')return response({error:'Method not allowed'},405);
 if(d.clubId&&d.clubId!==club.id)return response({error:'This source must belong to your club.'},403);
 if(d.action==='remove'){const link=(await rows()).find(r=>r.id===d.id);if(!link)return response({error:'Source not found'},404);await db.prepare('DELETE FROM records WHERE kind=? AND id=?').bind('sourceLinks',link.id).run();return response({ok:true});}
 const source=classifySource(d.type,d.url);let feed=null,issue='';if(source.provider&&source.type==='cso'){try{feed=await csoFeed(source.provider);}catch(e){issue=e.message;}}
 if(d.action==='preview')return response({source,feed,issue,needsLocation:source.type==='cso',doclingConnected:false});
 if(d.action!=='save')return response({error:'Unknown action'},400);
 if(source.supported&&d.confirmed!==true)return response({error:'Confirm the source location before connecting.'},400);
 const existing=await rows();if(existing.some(r=>r.url===source.url))return response({error:'This source is already saved.'},409);if(existing.length>=5)return response({error:'Up to five source links per club.'},400);
 const link={...source,id:crypto.randomUUID(),clubId:club.id,createdAt:new Date().toISOString(),status:source.supported?'Connected':source.type==='document'?'Waiting for Docling setup':'Needs a supported connector',scope:'Context only; upstream impact unverified'};
 await db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?)').bind('sourceLinks',link.id,JSON.stringify(link)).run();
 return response({ok:true,link,issue},201);
}
