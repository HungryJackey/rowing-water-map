import html from './page.js';
import seed from './seed.js';
import {collect,collectEPA,displayData} from './collector.js';
export async function conditions(bucket,fetcher=fetch,at=Date.now()){
 let object=await bucket.get('conditions/latest.json');let raw=object?await object.json():structuredClone(seed);
 const attempt=await bucket.get('conditions/attempt.json'),gate=attempt?await attempt.json():null;
 if(!gate||Date.parse(gate.next_attempt_at)<=at||(gate.schedule_version!==4)){
 // A conditional object write allows only one request to start each collection, across Worker instances.
 const lease=await bucket.put('conditions/attempt.json',JSON.stringify({health_version:1,schedule_version:4,next_attempt_at:new Date(at+120000).toISOString()}),{onlyIf:attempt?{etagMatches:attempt.etag}:{etagDoesNotMatch:'*'}});
 if(lease){if(!raw.next_hourly_at||Date.parse(raw.next_hourly_at)<=at){raw=await collect(raw,fetcher,at);raw.next_hourly_at=new Date((Math.floor(at/3600000)+1)*3600000).toISOString();}raw=await collectEPA(raw,fetcher,at);await bucket.put('conditions/latest.json',JSON.stringify(raw));await bucket.put('conditions/history/'+new Date(at).toISOString().slice(0,10)+'.json',JSON.stringify(raw));await bucket.put('conditions/attempt.json',JSON.stringify({health_version:1,schedule_version:4,next_attempt_at:new Date((Math.floor(at/900000)+1)*900000).toISOString()}));}
 }
 return displayData(raw,at);
}
export default {async fetch(request,env){const url=new URL(request.url);if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405});if(url.pathname==='/api/conditions'){try{if(!env.BUCKET)throw new Error('Data storage unavailable');const data=await conditions(env.BUCKET);return Response.json(url.searchParams.get('format')==='status'?{ok:true,checked_at:new Date().toISOString()}:data,{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}catch(e){console.error('conditions',e.message);return Response.json({error:'Data service temporarily unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}}
 if(url.pathname==='/'||url.pathname==='/index.html')return new Response(request.method==='HEAD'?null:html,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'}});return new Response('Not found',{status:404});}};
