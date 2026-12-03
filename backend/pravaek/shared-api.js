import {resolveSharedStatus} from './shared-status.js';
import {advisoryMatches,bacteriaRiverMatches,cityBacteriaMatches,coastalClubMatches,nearbyPublicStations,matchDistance} from './public-matches.js';
const sharedFields=['id','name','short','lat','lng','locationType','waterBody','waterType','tidal','tideStation','tideStationName','tideTimeZone','tideDock','tideMatchSource'];
const sharedPick=(row,keys)=>Object.fromEntries(keys.filter(k=>row?.[k]!==undefined).map(k=>[k,row[k]]));
export function mergeSharedClubs(base,overrides=[]){const map=new Map(base.map(c=>[c.id,{...c}]));for(const c of overrides){if(c.deleted)map.delete(c.id);else map.set(c.id,{...map.get(c.id),...c});}return [...map.values()];}
export function sharedConnections(club,platform,sources){
 const links=[];const add=(sourceId,station,kind,scope,setsColor,extra={})=>links.push({clubId:club.id,sourceId,station,kind,scope,setsColor,...extra});
 const a=advisoryMatches[club.id];if(a&&matchDistance(club,a)<=2)add('charles',a.station,'official-advisory','named location',true);
 if(bacteriaRiverMatches.includes(club.id))add('bacteria-alert','02335000','measured','upstream public station, not dock test',true);
 const m=cityBacteriaMatches[club.id]||coastalClubMatches[club.id];if(m)add(m.sourceId,m.station,m.sourceId==='orange-county'?'official-advisory':'measured','matched public station',true,sharedPick(m,['waterbody','locationSource','basis']));
 for(const s of nearbyPublicStations(club,sources)){add(s.key.split(':')[0],s.key.slice(s.key.indexOf(':')+1),'measured','nearby context only',false,{collectedAt:s.date,distanceKm:s.distanceKm});}
 if(club.tidal&&club.tideStation)add('noaa-tides',club.tideStation,'predicted','selected tide station',false);
 add('noaa-weather',null,'weather','club coordinates',true);
 for(const c of platform.connections||[])if(c.clubId===club.id&&c.station?.id)add('usgs-gauge',c.station.id,'measured','club-selected gauge, context only',false);
 for(const s of platform.sourceLinks||[])if(s.clubId===club.id&&s.supported)add(s.provider,null,s.type,'club-connected source, context only',false);
 return links;
}
export function sharedSnapshot(base,input,catalog=[],now=Date.now()){
 const platform=input.platform||{},clubs=mergeSharedClubs(base,platform.clubs),sources=input.sources||[];
 const generatedAt=new Date(now).toISOString();
 return {schemaVersion:'1',generatedAt,refreshAfterSeconds:60,expiresAt:new Date(now+120000).toISOString(),
  clubs:clubs.map(c=>sharedPick(c,sharedFields)),
  colors:clubs.map(c=>({clubId:c.id,...resolveSharedStatus(c,input,now),evaluatedAt:generatedAt})),
  connections:clubs.flatMap(c=>sharedConnections(c,platform,sources)),
  sources:catalog.map(s=>({...sharedPick(s,['id','name','url','type','contextOnly']),...sharedPick(sources.find(x=>x.id===s.id),['state','checkedAt','lastSuccessAt'])})),
  health:input.health||{},
  policy:'Colors follow the same rules as the map. unknown means grey. Source connections do not guarantee current data. Expired snapshots must not be presented as current.'};
}
const sharedHeaders={'access-control-allow-origin':'*','access-control-allow-methods':'GET, HEAD, OPTIONS','access-control-allow-headers':'Accept','cache-control':'no-store','x-content-type-options':'nosniff'};
export async function sharedApi(request,base,load,catalog=[]){
 const url=new URL(request.url);if(!url.pathname.startsWith('/api/v1/'))return null;
 const route=url.pathname.slice(8),respond=(data,status=200)=>new Response(request.method==='HEAD'?null:JSON.stringify(data),{status,headers:{...sharedHeaders,'content-type':'application/json; charset=utf-8'}});
 if(!['snapshot','clubs','connections','colors'].includes(route))return respond({error:'Unknown API route'},404);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:sharedHeaders});
 if(!['GET','HEAD'].includes(request.method))return respond({error:'Read-only API'},405);
 if([...url.searchParams.keys()].some(k=>k!=='club'))return respond({error:'Only the club filter is supported'},400);
 try{
  const snapshot=sharedSnapshot(base,await load(route),catalog),id=url.searchParams.get('club');
  if(id){if(!snapshot.clubs.some(c=>c.id===id))return respond({error:'Club not found'},404);snapshot.clubs=snapshot.clubs.filter(c=>c.id===id);snapshot.colors=snapshot.colors.filter(c=>c.clubId===id);snapshot.connections=snapshot.connections.filter(c=>c.clubId===id);}
  if(route!=='snapshot')for(const key of ['clubs','connections','colors'])if(key!==route)delete snapshot[key];
  return respond(snapshot);
 }catch{return respond({error:'Shared data temporarily unavailable. Do not use cached colors as current.',retryAfterSeconds:60},503);}
}
