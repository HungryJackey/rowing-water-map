// Public event catalogue from the team's reference map. Dates retain their review status.
export function normalizeRegattas(events,venues,meta){
 if(!Array.isArray(events)||!events.length||!Array.isArray(venues)||!venues.length)throw Error('Invalid event catalogue');
 const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'));
 const cleanVenues=venues.filter(v=>v&&typeof v.id==='string').map(v=>({...v,lat:Number.isFinite(v.lat)&&Math.abs(v.lat)<=90?v.lat:null,lng:Number.isFinite(v.lng)&&Math.abs(v.lng)<=180?v.lng:null}));
 const ids=new Set();const rows=events.filter(e=>e&&typeof e.id==='string'&&typeof e.name==='string'&&day(e.start_date)&&!ids.has(e.id)&&(ids.add(e.id),true)).map(e=>({...e,end_date:day(e.end_date)?e.end_date:e.start_date,categories:Array.isArray(e.categories)?e.categories:[],verification_status:e.verification_status||'needs review'}));
 if(!rows.length)throw Error('No valid events');
 return {events:rows,venues:cleanVenues,built:day(meta?.built)?meta.built:null,source:'https://rowing-water-map.rowing-water-map.workers.dev/#/regattas'};
}
export function filterRegattas(events,venues,filters={},today=new Date().toISOString().slice(0,10)){
 const byId=new Map(venues.map(v=>[v.id,v]));const q=(filters.search||'').trim().toLowerCase();
 return events.filter(e=>{const v=byId.get(e.venue_id)||{};const ended=e.end_date<today||e.status==='cancelled';return (filters.when==='all'||(filters.when==='past'?ended:!ended))&&(!filters.state||filters.state==='all'||v.state===filters.state)&&(!filters.type||filters.type==='all'||(filters.type==='championship'?e.championship:e.event_type===filters.type))&&(!filters.crew||filters.crew==='all'||e.categories.includes(filters.crew))&&(!q||[e.name,e.location_text,v.name,v.water,v.city,v.state].join(' ').toLowerCase().includes(q));}).sort((a,b)=>filters.when==='past'?b.start_date.localeCompare(a.start_date):a.start_date.localeCompare(b.start_date));
}
export async function regattasApi(request,env={}){
 const path=new URL(request.url).pathname;if(!['/api/regattas','/api/regattas-refresh'].includes(path))return null;
 if(request.method!=='GET')return Response.json({error:'GET required'},{status:405});
 if(path==='/api/regattas-refresh'){
  if(!env.DB)return Response.json({error:'Persistent database unavailable'},{status:503});
  const reports=await refreshOrganizerRegattas(env.DB);const ok=reports.every(s=>s.state==='ok');
  return Response.json({ok,checkedAt:new Date().toISOString(),sources:reports.map(s=>({name:s.name,state:s.state,count:s.events.length,lastSuccessAt:s.lastSuccessAt,error:s.error}))},{status:ok?200:502,headers:{'cache-control':'no-store'}});
 }
 let reports=[];if(env.DB){const rows=await env.DB.prepare("SELECT data FROM records WHERE kind=?").bind('regattaOrganizer').all();reports=rows.results.map(r=>JSON.parse(r.data));}
 return Response.json(mergeOrganizerRegattas({...REGATTA_SNAPSHOT,fallback:false,checkedAt:null},reports),{headers:{'cache-control':'no-store'}});
}
