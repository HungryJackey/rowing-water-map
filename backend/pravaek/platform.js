import {clubStatus} from './status.js';
import {workflowStaff,workflowAdmin,wfAll} from './workflow-api.js';
import {prepareMember,memberApi} from './member-api.js';
const JSON_HEADERS={'cache-control':'private, no-store','x-content-type-options':'nosniff'};
const json=(v,status=200,headers={})=>Response.json(v,{status,headers:{...JSON_HEADERS,...headers}});
const ADMIN_EMAIL='pravaek125@gmail.com';
const encoder=new TextEncoder();
export async function passwordHash(password,salt=crypto.randomUUID()) {
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:100000},key,256);
 return `pbkdf2:100000:${salt}:${Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('')}`;
}
async function matches(password,hash){if(typeof password!=='string'||password.length>256||!hash)return false;const expected=await passwordHash(password,hash.split(':')[2]);let diff=expected.length^hash.length;for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^hash.charCodeAt(i);return diff===0;}
async function digest(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s))),b=>b.toString(16).padStart(2,'0')).join('');}
function cookie(id,request,remove=false){return `r4w_session=${id}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${remove?0:28800}${new URL(request.url).protocol==='https:'?'; Secure':''}`;}
async function body(request){const text=await request.text();if(text.length>24000)throw Error('Request too large');return JSON.parse(text);}
const text=(v,max=300)=>typeof v==='string'?v.trim().slice(0,max):'';
function required(v,label){const s=text(v);if(!s)throw Error(label+' is required');return s;}
function choice(v,values,label){if(!values.includes(v))throw Error('Choose '+label);return v;}
function coord(v,min,max){if(v===''||v===null||v===undefined||!Number.isFinite(Number(v))||Number(v)<min||Number(v)>max)throw Error('Valid coordinates are required');return Number(v);}
function safeUrl(v){if(!v)return '';const u=new URL(v);if(!['https:','http:'].includes(u.protocol))throw Error('Website must use https or http');return u.href;}
export function validateRequest(d){const out={};for(const k of ['clubName','contactName','contactEmail','role','city','state','zip','waterBody'])out[k]=required(d[k],k);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.contactEmail))throw Error('Enter a valid email address');if(!/^\d{5}(-\d{4})?$/.test(out.zip))throw Error('Enter a US ZIP code');out.waterType=choice(d.waterType,['fresh','brackish','salt','not sure'],'water type');out.testing=choice(d.testing,['none','send to a lab','partner program','own lab'],'testing program');out.member=choice(d.member,['yes','no'],'USRowing membership');if(d.consent!==true)throw Error('Publication consent is required');out.consent=true;out.address=text(d.address);out.lat=coord(d.lat,-90,90);out.lng=coord(d.lng,-180,180);out.website=safeUrl(d.website);for(const k of ['lab','samplingDay','message'])out[k]=text(d[k],k==='message'?2000:300);return out;}
export function validateRecord(kind,d,id){
 if(kind==='clubs')return {id,name:required(d.name,'Club name'),lat:coord(d.lat,-90,90),lng:coord(d.lng,-180,180),waterType:choice(d.waterType,['fresh','brackish','salt','not sure'],'water type'),tidal:d.tidal===true,level:Number(choice(Number(d.level),[1,2,3],'club level')),testing:choice(d.testing||'none',['none','send to a lab','partner program','own lab'],'testing'),waterBody:text(d.waterBody),tideStation:/^\d{7}$/.test(d.tideStation||'')?d.tideStation:'',locationType:'Admin-verified launch / dock',deleted:d.deleted===true};
 if(kind==='testing')return {id,name:required(d.name,'Name'),type:choice(d.type,['certified lab','volunteer lab'],'lab type'),address:required(d.address,'Address'),lat:coord(d.lat,-90,90),lng:coord(d.lng,-180,180),website:safeUrl(d.website),phone:text(d.phone),notes:text(d.notes,2000)};
 if(kind==='partners')return {id,name:required(d.name,'Name'),type:required(d.type,'Type'),link:safeUrl(required(d.link,'Link')),clubs:Array.isArray(d.clubs)?d.clubs.map(x=>text(x)).filter(Boolean).slice(0,1500):[]};
 if(kind==='results'){if(!Number.isFinite(Number(d.value))||Number(d.value)<0||d.value==='')throw Error('Result must be a non-negative number');if(!Number.isFinite(Date.parse(d.date))||Date.parse(d.date)>Date.now())throw Error('Use a valid collection date in the past');return {id,clubId:required(d.clubId,'Club'),date:new Date(d.date).toISOString(),parameter:choice(d.parameter,['E. coli','Enterococci'],'parameter'),value:Number(d.value),unit:choice(d.unit,['CFU/100 mL','MPN/100 mL'],'unit'),method:required(d.method,'Method'),lab:required(d.lab,'Lab')};}
 if(kind==='hazards'){if(!Number.isFinite(Date.parse(d.start))||d.end&&(!Number.isFinite(Date.parse(d.end))||Date.parse(d.end)<Date.parse(d.start)))throw Error('Use valid start/end dates');return {id,clubId:required(d.clubId,'Club'),type:choice(d.type,['upstream-overflow','watershed-overflow','state-bloom-advisory','visible-bloom','microcystin','cylindrospermopsin','Vibrio','leptospirosis'],'hazard'),start:new Date(d.start).toISOString(),end:d.end?new Date(d.end).toISOString():null,value:d.value===''?null:Number(d.value),verified:true,source:safeUrl(required(d.source,'Source URL')),notes:text(d.notes,2000)};}
 throw Error('Unknown record type');
}
export async function readRecords(db,kind){return (await db.prepare('SELECT data FROM records WHERE kind = ?').bind(kind).all()).results.map(r=>JSON.parse(r.data));}
async function upsert(db,kind,id,data){return db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind(kind,id,JSON.stringify(data)).run();}
export async function platformApi(request,env,baseClubs){
 const url=new URL(request.url),p=url.pathname,db=env.DB;
 if(!p.startsWith('/api/platform/'))return null;
 if(!db)return json({error:'Persistent database is unavailable. Nothing was saved.'},503);
 try{
 if(request.method!=='GET'&&request.headers.get('origin')!==url.origin)return json({error:'Same-origin request required'},403);
 if(p==='/api/platform/auth/login'&&request.method==='POST'){
  const d=await body(request),email=text(d.email).toLowerCase();
  const partnerRow=await db.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind('wfAccounts',await digest(email)).first();
  const partner=partnerRow?JSON.parse(partnerRow.data):null;
  const route=email===ADMIN_EMAIL?'login':partner&&partner.status!=='Invited'?'partners/login':'member/login';
  const target=new URL('/api/platform/'+route,url);const res=await platformApi(new Request(target,{method:'POST',headers:request.headers,body:JSON.stringify({...d,email})}),env,baseClubs);
  if(!res.ok)return res;
  const payload=await res.json(),role=route==='login'?'admin':route==='partners/login'?partner.role:'club';
  const headers=new Headers(res.headers);for(const name of ['r4w_session','r4w_club','r4w_partner'])if(name!==({admin:'r4w_session',club:'r4w_club',provider:'r4w_partner',verifier:'r4w_partner'})[role])headers.append('set-cookie',name+'=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0; Secure');
  return Response.json({...payload,role,destination:role==='admin'?'/admin':role==='club'?'/club':role==='verifier'?'/verifier':'/testing-provider'},{headers});
 }
 if(p==='/api/platform/auth/session'&&request.method==='GET'){
  for(const [path,role,destination] of [['session','admin','/admin'],['partners/me',null,null],['member/me','club','/club']]){
   const res=await platformApi(new Request(new URL('/api/platform/'+path,url),{headers:request.headers}),env,baseClubs);
   if(res.ok){const d=await res.json(),r=role||d.account.role;return json({role:r,destination:destination||(r==='verifier'?'/verifier':'/testing-provider'),mustChange:d.mustChange||false});}
  }
  return json({error:'Please sign in.'},401);
 }
 if(p==='/api/platform/directory'&&request.method==='GET'){
  const directory=new Map(baseClubs.map(c=>[c.id,c]));for(const c of await readRecords(db,'clubs')){if(c.deleted)directory.delete(c.id);else directory.set(c.id,{...directory.get(c.id),...c});}
  const q=(url.searchParams.get('q')||'').trim().toLowerCase();
  return json({clubs:[...directory.values()].filter(c=>q.length>=2&&(c.name+' '+(c.waterBody||'')).toLowerCase().includes(q)).slice(0,30).map(c=>({id:c.id,name:c.name,lat:c.lat,lng:c.lng,waterBody:c.waterBody||'',locationType:c.locationType||''}))});
 }
 if(p==='/api/platform/public'&&request.method==='GET'){
  const [clubs,testing,partners,results,hazards,connections,sourceLinks,publicSelections,owners]=await Promise.all(['clubs','testing','partners','results','hazards','connections','sourceLinks','publicSelections','clubOwners'].map(k=>readRecords(db,k)));
  const weatherRain=Object.fromEntries((await readRecords(db,'weatherSnapshots')).map(w=>[w.clubId,{...w.rain,rain24:Date.now()-Date.parse(w.rain?.time)>3*3600000?null:w.rain?.rain24,rain48:Date.now()-Date.parse(w.rain?.time48)>3*3600000?null:w.rain?.rain48}]));
  const hiddenClubIds=(await readRecords(db,'reportVisibility')).filter(v=>v.hideResults===true).map(v=>v.clubId),hidden=new Set(hiddenClubIds);
  const directory=new Map(baseClubs.map(c=>[c.id,c]));for(const c of clubs)directory.set(c.id,{...directory.get(c.id),...c});
  const privateStatuses=Object.fromEntries(hiddenClubIds.map(id=>{const status=clubStatus(directory.get(id)||{}, {results:results.filter(r=>r.clubId===id)});return [id,{...status,reason:status.trigger==='bacteria'?({red:'Club bacteria testing exceeds the red threshold. Test details are private.',amber:'Club bacteria testing is in the caution range. Test details are private.',green:'Current club bacteria testing meets project criteria. Test details are private.'}[status.tone]):'No current qualifying club bacteria result. Test details are private.'}];}));
  return json({hiddenClubIds,privateStatuses,weatherRain,reviewedReports:(await wfAll(db,'wfReports')).filter(r=>r.state==='Accepted'&&!hidden.has(r.clubId)).map(r=>({id:r.id,clubId:r.clubId,parameter:r.parameter,value:r.value,unit:r.unit,qualifier:r.qualifier||'',method:r.method,collectedAt:r.collectedAt,providerName:r.providerName,providerType:r.providerType,reviewedAt:r.review.at})),scorecards:(await wfAll(db,'wfPublications')).filter(r=>!hidden.has(r.clubId)),claimedClubIds:(await db.prepare('SELECT id FROM records WHERE kind=?').bind('clubOwners').all()).results.map(r=>r.id),publicSelections:publicSelections.map(({clubId,action,stationKey,updatedAt})=>({clubId,action,stationKey,updatedAt})),clubs,testing,partners,results:results.filter(r=>!hidden.has(r.clubId)),hazards,connections,sourceLinks:sourceLinks.filter(s=>s.supported&&!hidden.has(s.clubId))});
 }
 if(p==='/api/platform/join'&&request.method==='POST'){
  const d=await body(request);if(d.company)return json({message:'Request received. Thank you.'});
  const ip=await digest('join:'+request.headers.get('cf-connecting-ip'));
  const limit=await db.prepare('SELECT * FROM rate_limits WHERE id=?').bind(ip).first();
  if(limit&&limit.locked_until>Date.now()&&limit.attempts>=5)return json({error:'Too many requests. Please try again in 15 minutes.'},429);
  const clean=validateRequest(d),id=crypto.randomUUID();
  if(d.claimClubId){const claimId=text(d.claimClubId),record=(await readRecords(db,'clubs')).find(c=>c.id===claimId),target=record||baseClubs.find(c=>c.id===claimId);if(!target||target.deleted)return json({error:'Choose an existing club from the directory.'},400);clean.claimClubId=claimId;clean.claimClubName=target.name;}
  const member=await prepareMember(db,d,id);
  await db.batch([...member.statements,db.prepare('INSERT INTO requests(id,created_at,data) VALUES(?,?,?)').bind(id,new Date().toISOString(),JSON.stringify(clean)),db.prepare('INSERT INTO rate_limits(id,attempts,locked_until) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET attempts=CASE WHEN locked_until < ? THEN 1 ELSE attempts+1 END,locked_until=excluded.locked_until').bind(ip,Date.now()+900000,Date.now())]);
  return json({id,status:'Pending',recoveryCode:member.recoveryCode,message:'Thank you. Your request is Pending review.'},201);
 }
 if(p.startsWith('/api/platform/partners/'))return await workflowStaff(request,db,env.BUCKET,baseClubs);
 if(p.startsWith('/api/platform/member/'))return await memberApi(request,db,env.BUCKET);
 if(p==='/api/platform/login'&&request.method==='POST'){
  const d=await body(request),now=Date.now();
  // A single account-level counter cannot be bypassed by rotating IP addresses.
  const lock=await db.prepare('SELECT * FROM rate_limits WHERE id=?').bind('admin-login').first();
  if(lock?.locked_until>now)return json({error:'Account locked. Try again in 15 minutes.'},429);
  if(lock?.locked_until&&lock.locked_until<=now)await db.prepare('DELETE FROM rate_limits WHERE id=?').bind('admin-login').run();
  const account=await db.prepare('SELECT * FROM admin_account WHERE id=?').bind('admin').first();
  const hash=account?.password_hash||env.ADMIN_INITIAL_HASH;
  if(!hash)return json({error:'Admin authentication has not been configured.'},503);
  const valid=await matches(d.password,hash);
  if(text(d.email).toLowerCase()!==ADMIN_EMAIL||!valid){
   const count=lock?.locked_until&&lock.locked_until<=now?1:(lock?.attempts||0)+1;
   await db.prepare('INSERT INTO rate_limits(id,attempts,locked_until) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET attempts=attempts+1,locked_until=CASE WHEN attempts+1>=5 THEN ? ELSE 0 END').bind('admin-login',count,count>=5?now+900000:0,now+900000).run();
   return json({error:count>=5?'Five unsuccessful attempts. Account locked for 15 minutes.':'Incorrect email or password.'},count>=5?429:401);
  }
  if(!account)await db.prepare('INSERT OR IGNORE INTO admin_account(id,password_hash,must_change) VALUES(?,?,1)').bind('admin',hash).run();
  await db.prepare('DELETE FROM rate_limits WHERE id=?').bind('admin-login').run();
  const token=crypto.randomUUID()+crypto.randomUUID();await db.prepare('INSERT INTO sessions(id,expires_at) VALUES(?,?)').bind(await digest(token),now+28800000).run();
  return json({authenticated:true,mustChange:!account||!!account.must_change},200,{'set-cookie':cookie(token,request)});
 }
 const token=(request.headers.get('cookie')||'').match(/(?:^|;\s*)r4w_session=([^;]+)/)?.[1];
 const session=token&&await db.prepare('SELECT * FROM sessions WHERE id=? AND expires_at>?').bind(await digest(token),Date.now()).first();
 if(!session)return json({error:'Please log in.'},401);
 const account=await db.prepare('SELECT * FROM admin_account WHERE id=?').bind('admin').first();
 if(p==='/api/platform/session')return json({authenticated:true,mustChange:!!account.must_change});
 if(p==='/api/platform/logout'&&request.method==='POST'){await db.prepare('DELETE FROM sessions WHERE id=?').bind(await digest(token)).run();return json({ok:true},200,{'set-cookie':cookie('',request,true)});}
 if(p==='/api/platform/password'&&request.method==='POST'){
  const d=await body(request);if(typeof d.newPassword!=='string'||d.newPassword.length<8||d.newPassword.length>128)return json({error:'Use a new password of 8–128 characters.'},400);
  if(!await matches(d.currentPassword,account.password_hash))return json({error:'Current password is incorrect.'},400);
  if(await matches(d.newPassword,account.password_hash))return json({error:'Choose a different password.'},400);
  await db.batch([db.prepare('UPDATE admin_account SET password_hash=?,must_change=0 WHERE id=?').bind(await passwordHash(d.newPassword),'admin'),db.prepare('DELETE FROM sessions').bind()]);
  return json({ok:true,message:'Password changed. Please sign in again.'},200,{'set-cookie':cookie('',request,true)});
 }
 if(account.must_change)return json({error:'Change your initial password before using the dashboard.',mustChange:true},403);
 if(p==='/api/platform/report-file'&&request.method==='GET'){
  const report=(await wfAll(db,'wfReports')).find(r=>r.id===url.searchParams.get('id'));
  if(!report?.objectKey)return json({error:'Report not found'},404);
  const file=await env.BUCKET?.get(report.objectKey);if(!file)return json({error:'File unavailable'},404);
  return new Response(file.body,{headers:{'content-type':'application/pdf','content-disposition':'attachment; filename="lab-report.pdf"','cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"sandbox"}});
 }
 if(p==='/api/platform/workflow')return await workflowAdmin(request,db);
 if(p==='/api/platform/admin'&&request.method==='GET')return json({requests:(await db.prepare('SELECT * FROM requests ORDER BY created_at DESC').all()).results.map(r=>({...r,data:JSON.parse(r.data)})),clubs:baseClubs,records:Object.fromEntries(await Promise.all(['clubs','testing','partners','results','hazards'].map(async k=>[k,await readRecords(db,k)])))});
 if(p==='/api/platform/request'&&request.method==='POST'){
  const d=await body(request),existing=await db.prepare('SELECT * FROM requests WHERE id=?').bind(text(d.id)).first();if(!existing)return json({error:'Request not found'},404);
  const clean=validateRequest(d.data),status=choice(d.status,['Pending','Approved','Rejected'],'request status');
  const original=JSON.parse(existing.data);if(original.claimClubId){clean.claimClubId=original.claimClubId;clean.claimClubName=original.claimClubName;}
  const targetId=clean.claimClubId||'club-'+d.id;
  if(status==='Approved'&&existing.status!=='Approved'){
   if(clean.claimClubId&&d.claimVerified!==true)return json({error:'Verify the representative and the selected club before approving this claim.'},400);
   const owner=await db.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind('clubOwners',targetId).first();
   const approvedRequests=(await db.prepare('SELECT * FROM requests WHERE status=?').bind('Approved').all()).results;
   if(owner&&JSON.parse(owner.data).requestId!==d.id||approvedRequests.some(r=>r.id!==d.id&&(JSON.parse(r.data).claimClubId||'club-'+r.id)===targetId))return json({error:'This club already has an approved account. Use account recovery; a second claim cannot replace it.'},409);
  }
  const actions=[db.prepare('UPDATE requests SET data=?,status=?,note=? WHERE id=?').bind(JSON.stringify(clean),status,text(d.note,2000),d.id)];
  if(status==='Approved'&&existing.status!=='Approved'){
   const id=targetId,stored=(await readRecords(db,'clubs')).find(c=>c.id===id),target=stored||baseClubs.find(c=>c.id===id);
   if(clean.claimClubId&&(!target||target.deleted))return json({error:'The selected directory club is no longer available.'},400);
   const club={...target,...validateRecord('clubs',{name:target?.name||clean.clubName,lat:clean.lat,lng:clean.lng,waterType:clean.waterType,tidal:target?.tidal||false,level:target?.level||1,testing:clean.testing,waterBody:clean.waterBody,tideStation:target?.tideStation||''},id)};
   actions.push(db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?)').bind('clubOwners',id,JSON.stringify({requestId:d.id})));
   actions.push(db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('clubs',id,JSON.stringify(club)));
  }
  if(existing.status==='Approved'&&status!=='Approved')actions.push(db.prepare('DELETE FROM records WHERE kind=? AND id=?').bind('clubOwners',targetId));
  await db.batch(actions);return json({ok:true,status});
 }
 if(p==='/api/platform/record'&&request.method==='POST'){
  const d=await body(request),kind=choice(d.kind,['clubs','testing','partners','results','hazards'],'record type'),id=text(d.id)||crypto.randomUUID();
  const clean=validateRecord(kind,d.data,id);await upsert(db,kind,id,clean);return json({ok:true,record:clean});
 }
 if(p==='/api/platform/record'&&request.method==='DELETE'){
  const d=await body(request),kind=choice(d.kind,['clubs','testing','partners','results','hazards'],'record type'),id=required(d.id,'ID');
  if(kind==='clubs'){
   await upsert(db,'clubs',id,{id,deleted:true});
   const [results,hazards,partners]=await Promise.all(['results','hazards','partners'].map(k=>readRecords(db,k)));
   for(const [k,list] of [['results',results],['hazards',hazards]])for(const r of list.filter(r=>r.clubId===id))await db.prepare('DELETE FROM records WHERE kind=? AND id=?').bind(k,r.id).run();
   for(const r of partners.filter(r=>r.clubs.includes(id)))await upsert(db,'partners',r.id,{...r,clubs:r.clubs.filter(c=>c!==id)});
  }else await db.prepare('DELETE FROM records WHERE kind=? AND id=?').bind(kind,id).run();
  return json({ok:true});
 }
 return json({error:'Not found'},404);
 }catch(e){return json({error:e.message?.includes('SQL')?'Storage unavailable':e.message||'Unable to complete request'},400);}
}
