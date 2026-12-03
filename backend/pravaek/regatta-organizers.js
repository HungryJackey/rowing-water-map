// Fixed, public organizer sources only. No visitor-supplied URLs or event values.
export const REGATTA_ORGANIZERS=[
 {id:'usrowing-domestic',name:'USRowing',url:'https://usrowing.org/news/usrowing-announces-2027-and-2028-domestic-regatta-schedule',adapter:'usrowing'},
 {id:'schuylkill-navy',name:'Schuylkill Navy of Philadelphia',url:'https://boathouserow.org/events/',adapter:'navy'}
];
function regattaText(s){return String(s).replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/&#x27;|&#39;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();}
export function parseRegattaDates(text){
 const m=regattaText(text).match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:\s*[-–—]\s*(?:(January|February|March|April|May|June|July|August|September|October|November|December)\s+)?(\d{1,2}))?,\s*(20\d{2})\b/);if(!m)return null;
 const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
 const iso=(mo,d)=>`${m[5]}-${String(months.indexOf(mo)+1).padStart(2,'0')}-${d.padStart(2,'0')}`;const start=iso(m[1],m[2]),end=iso(m[3]||m[1],m[4]||m[2]);
 if([start,end].some(d=>!Number.isFinite(Date.parse(d))||new Date(d+'T12:00:00Z').toISOString().slice(0,10)!==d)||end<start)return null;
 return {start_date:start,end_date:end,matched:m[0]};
}
export function regattaIdentity(e){return e.name.toLowerCase().replace(/usrowing|us rowing/g,'').replace(/\b20\d{2}\b/g,'').replace(/[^a-z0-9]/g,'')+':'+e.start_date.slice(0,4);}
function makeOrganizerEvent(source,name,date,location,link){const slug=name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');return {id:source.id+':'+slug+':'+date.start_date.slice(0,4),name,...date,location_text:location,venue_id:source.id==='schuylkill-navy'?'schuylkill':source.id+':'+slug+':'+date.start_date.slice(0,4),event_type:/head of/i.test(name)?'head_race':/beach/i.test(name)?'coastal':'regatta',championship:/championship/i.test(name),categories:/youth/i.test(name)?['Junior']:/masters/i.test(name)?['Masters']:[],host:source.name,public_url:link||source.url,source_url:source.url,data_source:source.name+' official schedule',verification_status:'Published by organizer; not independently verified',status:'scheduled',directOrganizer:true};}
export function parseOrganizerRegattas(source,html){
 const rows=[];if(source.adapter==='usrowing'){
  for(const item of html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)){const text=regattaText(item[1]);if(!/^USRowing\s/.test(text)||/Indoor/i.test(text))continue;const date=parseRegattaDates(text);if(!date)continue;const name=text.slice(0,text.indexOf(date.matched)).replace(/[,\s]+$/,'');const loc=text.slice(text.indexOf(date.matched)+date.matched.length).replace(/^[,\s]+/,'').trim();rows.push(makeOrganizerEvent(source,name,date,loc,source.url));}
 }else if(source.adapter==='navy'){
  const cards=/<p\b[^>]*>([^<]+)<\/p>\s*<h3\b[^>]*>([\s\S]*?)<\/h3>/gi;
  for(const m of html.matchAll(cards)){const name=regattaText(m[2]),date=parseRegattaDates(m[1]);if(!date||/indoor|erg|\brun\b|party/i.test(name)||!/(regatta|championship)/i.test(name))continue;const tail=html.slice(m.index+m[0].length).split(/<h[23]\b/)[0];const href=tail.match(/href="(https:\/\/[^"<>]+)"/);rows.push(makeOrganizerEvent(source,name,date,'Philadelphia, PA',href?href[1].replaceAll('&amp;','&'):source.url));}
 }
 if(!rows.length)throw Error('No dated on-water races found. Source format may have changed.');
 return [...new Map(rows.map(e=>[e.id,e])).values()];
}
var regattaRefreshInflight=null;
export async function refreshOrganizerRegattas(db,fetcher=fetch,now=Date.now()){
 if(regattaRefreshInflight)return regattaRefreshInflight;
 const job=(async()=>{const reports=await Promise.all(REGATTA_ORGANIZERS.map(async source=>{
  const row=await db.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind('regattaOrganizer',source.id).first();const old=row?JSON.parse(row.data):null;
  if(old&&now-Date.parse(old.checkedAt)<(old.state==='ok'?6*3600000:30*60000))return old;
  const checkedAt=new Date(now).toISOString();let record;
  try{const r=await fetcher(source.url,{signal:AbortSignal.timeout(15000),headers:{accept:'text/html'}});if(!r.ok)throw Error('HTTP '+r.status);const html=await r.text();if(html.length>4000000)throw Error('Source too large');let events=parseOrganizerRegattas(source,html);const prior=new Map((old?.events||[]).map(e=>[e.id,e]));events=events.map(e=>{const previous=prior.get(e.id),changed=previous&&['start_date','end_date','location_text','status'].some(k=>previous[k]!==e[k]);return {...e,sourceCheckedAt:checkedAt,changedAt:changed?checkedAt:previous?.changedAt||null,previousDates:changed?{start:previous.start_date,end:previous.end_date}:previous?.previousDates||null};});
   // Disappearance is not evidence of cancellation. Retain it, explicitly marked.
   const ids=new Set(events.map(e=>e.id));events.push(...(old?.events||[]).filter(e=>!ids.has(e.id)).map(e=>({...e,notCurrentlyListed:true,verification_status:'No longer listed by source; confirm with organizer'})));
   record={...source,checkedAt,lastSuccessAt:checkedAt,state:'ok',events,error:null};
  }catch(e){record={...source,checkedAt,lastSuccessAt:old?.lastSuccessAt||null,state:'error',events:old?.events||[],error:String(e.message).slice(0,180)};}
  await db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('regattaOrganizer',source.id,JSON.stringify(record)).run();return record;
 }));return reports;})();regattaRefreshInflight=job;try{return await job;}finally{regattaRefreshInflight=null;}
}
export function mergeOrganizerRegattas(base,reports){
 const events=new Map(base.events.map(e=>[regattaIdentity(e),e]));const venues=new Map(base.venues.map(v=>[v.id,v]));
 const states={'Okla.':'OK','Calif.':'CA','N.J.':'NJ','Ga.':'GA','Wash.':'WA','N.Y.':'NY','Fla.':'FL','Ind.':'IN'};
 for(const report of reports)for(const e of report.events||[]){let current={...e,sourceState:report.state};const previous=events.get(regattaIdentity(e));
  // Only inherit an approximate venue if the published location agrees with the old entry.
  if(previous&&previous.location_text===e.location_text)current.venue_id=previous.venue_id;
  if(!venues.has(current.venue_id)){const bits=e.location_text.split(',');const state=states[bits.at(-1)?.trim()]||'';venues.set(current.venue_id,{id:current.venue_id,name:e.location_text,city:bits[0],state,lat:null,lng:null,water:null,verification_status:'Exact venue not supplied; no map point inferred'});}
  events.set(regattaIdentity(e),current);
 }
 return {...base,events:[...events.values()],venues:[...venues.values()],organizerSources:reports.map(({events,...s})=>({...s,eventCount:events.length})),directOrganizerCount:[...events.values()].filter(e=>e.directOrganizer).length};
}
