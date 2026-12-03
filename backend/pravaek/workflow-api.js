import {passwordHash} from './platform.js';
import {WQ_VERSION,WQ_TASKS,WQ_STATUSES,wqScore,wqValidateSteps,wqRegion} from './wq-scorecard.js';
const wfJson=(d,s=200,h={})=>Response.json(d,{status:s,headers:{'cache-control':'private, no-store',...h}});
async function wfHash(v){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)))].map(n=>n.toString(16).padStart(2,'0')).join('');}
async function wfGet(db,kind,id){const r=await db.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind(kind,id).first();return r?JSON.parse(r.data):null;}
export async function wfAll(db,kind){return (await db.prepare('SELECT data FROM records WHERE kind=?').bind(kind).all()).results.map(r=>JSON.parse(r.data));}
function wfStatement(db,kind,id,d){return db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind(kind,id,JSON.stringify(d));}
const wfSave=(db,k,id,d)=>wfStatement(db,k,id,d).run();
const wfText=(v,n=1500)=>String(v||'').trim().slice(0,n);
function wfNeed(v,name){const s=wfText(v);if(!s)throw Error(name+' is required.');return s;}
function wfUrl(v){const u=new URL(v);if(!['https:','http:'].includes(u.protocol))throw Error('Use a public http(s) link.');return u.href;}
function wfPassword(p){if(typeof p!=='string'||p.length<8||p.length>128)throw Error('Use 8–128 characters for your password.');}
async function wfMatch(p,h){if(typeof p!=='string'||p.length>128||!h)return false;const a=await passwordHash(p,h.split(':')[2]);let d=a.length^h.length;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^h.charCodeAt(i);return d===0;}
const wfCookie=(token,request,remove=false)=>`r4w_partner=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${remove?0:28800}${new URL(request.url).protocol==='https:'?'; Secure':''}`;
async function wfBody(request){const t=await request.text();if(t.length>100000)throw Error('Submission too large.');return JSON.parse(t);}
function wfPublicAccount(a){const {passwordHash,recoveryHash,inviteHash,...publicFields}=a;return publicFields;}
async function wfAudit(db,actor,action,target){const id=crypto.randomUUID();await wfSave(db,'wfAudit',id,{id,actor,action,target,at:new Date().toISOString()});}
export async function workflowAdmin(request,db){
 const path=new URL(request.url).pathname.split('/').pop();
 if(path==='workflow'&&request.method==='GET')return wfJson({reports:(await wfAll(db,'wfReports')).map(({objectKey,...r})=>r),accounts:(await wfAll(db,'wfAccounts')).map(wfPublicAccount),audit:(await wfAll(db,'wfAudit')).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,100)});
 if(path!=='workflow'||request.method!=='POST')return null;
 const d=await wfBody(request);
 if(d.action==='invite'){
  const email=wfNeed(d.email,'Email').toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email.');
  const id=await wfHash(email);if(await wfGet(db,'wfAccounts',id))throw Error('An account already exists.');
  const code=crypto.randomUUID()+crypto.randomUUID();await wfSave(db,'wfAccounts',id,{id,email,name:wfNeed(d.name,'Reviewer name'),role:'verifier',status:'Invited',inviteHash:await wfHash(code),inviteExpires:Date.now()+7*86400000,createdAt:new Date().toISOString()});await wfAudit(db,'admin','invited verifier',id);return wfJson({code,message:'Give this one-time activation code to the verifier securely. It expires in 7 days.'});
 }
 const a=await wfGet(db,'wfAccounts',d.id);if(!a)throw Error('Account not found.');
 if(!['approve','reject','suspend'].includes(d.action))throw Error('Choose an action.');
 const note=wfNeed(d.note,'Review record');
 if(d.action==='approve'){
  if(a.role!=='provider')throw Error('Verifier accounts are activated with their invitation.');
  if(d.identityChecked!==true||d.contactChecked!==true)throw Error('Confirm independent identity and contact checks.');
  if(!['Accredited laboratory','Community testing provider'].includes(d.providerType))throw Error('Choose the verified provider type.');
  a.verification={source:wfUrl(wfNeed(d.source,'Independent source')),scope:wfNeed(d.scope,'Approved tests and methods'),providerType:d.providerType,note,checkedAt:new Date().toISOString(),checkedBy:'admin'};a.status='Approved';
 }else a.status=d.action==='reject'?'Rejected':'Suspended';
 a.reviewNote=note;await wfSave(db,'wfAccounts',a.id,a);await wfAudit(db,'admin',d.action,a.id);return wfJson({ok:true});
}
async function wfActiveClub(db,id){
 const club=await wfGet(db,'clubs',id);if(!club||club.deleted)return null;
 const rows=(await db.prepare('SELECT * FROM requests WHERE status=?').bind('Approved').all()).results;
 return rows.some(r=>(JSON.parse(r.data).claimClubId||'club-'+r.id)===id)?club:null;
}
async function wfClubConnections(request,db,account,club,d){
 const all=(await wfAll(db,'wfConnections')).filter(c=>c.clubId===club.id);
 if(request.method==='GET')return wfJson({canManage:account.memberRole==='manager',connections:await Promise.all(all.map(async c=>{const p=await wfGet(db,'wfAccounts',c.providerId);return {...c,provider:p?{name:p.name,website:p.website,email:p.email,status:p.status,type:p.verification?.providerType,scope:p.verification?.scope}:null};}))});
 if(request.method!=='POST')return wfJson({error:'Method not allowed'},405);
 if(account.memberRole!=='manager')return wfJson({error:'Only your club manager can approve or remove a lab connection.'},403);
 const c=all.find(c=>c.id===d.id);if(!c)throw Error('Connection not found for your club.');
 if(!['approve','reject','revoke'].includes(d.action))throw Error('Choose a connection decision.');
 if(d.action==='approve'){
  const p=await wfGet(db,'wfAccounts',c.providerId);if(p?.role!=='provider'||p.status!=='Approved')throw Error('The lab must have an approved, active provider account.');
  if(c.status!=='Pending')throw Error('Only pending requests can be approved.');
 }else if(d.action==='reject'&&c.status!=='Pending'||d.action==='revoke'&&c.status!=='Approved')throw Error('This connection has already changed. Refresh the page.');
 c.status={approve:'Approved',reject:'Rejected',revoke:'Revoked'}[d.action];c.updatedAt=new Date().toISOString();c.decidedBy=account.email;
 await wfSave(db,'wfConnections',c.id,c);await wfAudit(db,account.email,'lab connection '+d.action,c.id);return wfJson({ok:true});
}
async function wfProviderConnections(request,db,a,d){
 const u=new URL(request.url),all=(await wfAll(db,'wfConnections')).filter(c=>c.providerId===a.id);
 if(request.method==='GET'){
  const q=(u.searchParams.get('q')||'').trim().toLowerCase(),clubs=[];
  if(q.length>=2)for(const c of await wfAll(db,'clubs'))if(!c.deleted&&c.name.toLowerCase().includes(q)&&await wfActiveClub(db,c.id))clubs.push({id:c.id,name:c.name});
  return wfJson({clubs:clubs.slice(0,30),connections:await Promise.all(all.map(async c=>({id:c.id,clubId:c.clubId,clubName:c.clubName,status:c.status,updatedAt:c.updatedAt,canUpload:c.status==='Approved'&&!!await wfActiveClub(db,c.clubId)})))});
 }
 if(request.method!=='POST'||d.action!=='request')return wfJson({error:'Choose a valid request'},400);
 const club=await wfActiveClub(db,wfNeed(d.clubId,'Club'));if(!club)throw Error('The club must claim its page and be approved before connecting a lab.');
 const id=await wfHash(a.id+':'+club.id),prior=all.find(c=>c.id===id);if(prior&&['Pending','Approved'].includes(prior.status))throw Error('You already have a pending or approved connection with this club.');
 if(all.length>=100&&!prior)throw Error('Connection limit reached.');
 const c={id,providerId:a.id,clubId:club.id,clubName:club.name,status:'Pending',requestedAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
 await wfSave(db,'wfConnections',id,c);await wfAudit(db,a.id,'requested club connection',id);return wfJson({ok:true,status:'Pending'},201);
}
export async function workflowMember(request,db,account,club,d){
 const path=new URL(request.url).pathname.split('/').pop();if(!['water-scorecards','water-reports','lab-connections'].includes(path))return null;
 if(path==='lab-connections')return wfClubConnections(request,db,account,club,d);
 if(path==='water-reports')return wfJson({reports:(await wfAll(db,'wfReports')).filter(r=>r.clubId===club.id).map(({objectKey,...r})=>r)});
 const all=(await wfAll(db,'wfEvents')).filter(e=>e.clubId===club.id);
 if(request.method==='GET'){for(const e of all){const sub=e.submissionId&&await wfGet(db,'wfSubmissions',e.submissionId);if(sub?.review)e.review=sub.review;}return wfJson({events:all,publications:(await wfAll(db,'wfPublications')).filter(e=>e.clubId===club.id)});}
 if(request.method!=='POST')return wfJson({error:'Method not allowed'},405);
 if(d.action==='create'){
  if(all.length>=50)throw Error('Maximum 50 event scorecards.');
  const date=String(d.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Enter a valid event date.');
  const e={id:crypto.randomUUID(),clubId:club.id,clubName:club.name,name:wfNeed(d.name,'Event name'),date,region:d.region?wqRegion(d.region):null,version:WQ_VERSION,revision:0,steps:{},status:'Draft',createdBy:account.email};await wfSave(db,'wfEvents',e.id,e);return wfJson({event:e},201);
 }
 const e=all.find(e=>e.id===d.id);if(!e)throw Error('Event not found for your club.');
 if(d.action==='reopen'){e.status='Draft';e.revision++;await wfSave(db,'wfEvents',e.id,e);return wfJson({event:e});}
 if(e.status!=='Draft')throw Error('Start a revision before changing a submitted checklist.');
 if(d.action==='region'){e.region=wqRegion(d.region);e.revision++;
 }else if(d.action==='step'){
  if(!WQ_TASKS.some(t=>t.id===d.step)||!WQ_STATUSES.includes(d.status))throw Error('Choose a valid requirement and status.');
  e.steps[d.step]={status:d.status,doneWhen:wfText(d.doneWhen,500),evidence:wfText(d.evidence),updatedAt:new Date().toISOString(),updatedBy:account.email};e.revision++;
 }else if(d.action==='submit'){
  e.region=wqRegion(e.region);
  e.steps=wqValidateSteps(Object.fromEntries(WQ_TASKS.map(t=>[t.id,e.steps[t.id]||{status:'Not yet'}])));
  const submission={...e,id:crypto.randomUUID(),eventId:e.id,submittedBy:account.email,submittedAt:new Date().toISOString(),state:'Pending',reportIds:(await wfAll(db,'wfReports')).filter(r=>r.clubId===club.id).map(r=>r.id)};
  e.status='Submitted';e.submissionId=submission.id;
  await db.batch([wfStatement(db,'wfSubmissions',submission.id,submission),wfStatement(db,'wfEvents',e.id,e)]);return wfJson({event:e});
 }else throw Error('Unknown action.');
 await wfSave(db,'wfEvents',e.id,e);return wfJson({event:e});
}
export async function workflowStaff(request,db,bucket,baseClubs){
 const u=new URL(request.url),path=u.pathname.split('/').pop();let d={};if(request.method==='POST'&&path!=='upload')d=await wfBody(request);
 if(['register','activate','login','recover'].includes(path)&&request.method==='POST'){
  const email=wfNeed(d.email,'Email').toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email.');
  const id=await wfHash(email),lockId='wf-login:'+id,now=Date.now();let a=await wfGet(db,'wfAccounts',id);
  const lock=await db.prepare('SELECT * FROM rate_limits WHERE id=?').bind(lockId).first();if(lock?.locked_until>now)return wfJson({error:'Too many attempts. Try again in 15 minutes.'},429);
  if(d.company)return wfJson({message:'Application received.'});
  if(path==='register'){
   if(a)throw Error('An account already exists. Sign in or use recovery.');wfPassword(d.password);
   const ip='wf-register:'+await wfHash(request.headers.get('cf-connecting-ip')||'local');const limits=await db.prepare('SELECT * FROM rate_limits WHERE id=?').bind(ip).first();if(limits?.locked_until>now&&limits.attempts>=5)return wfJson({error:'Too many applications. Try later.'},429);
   const recoveryCode=crypto.randomUUID()+crypto.randomUUID();a={id,email,name:wfNeed(d.name,'Organization'),website:wfUrl(wfNeed(d.website,'Official website')),contact:wfNeed(d.contact,'Contact name and phone'),address:wfNeed(d.address,'Testing location'),claimedScope:wfNeed(d.scope,'Tests and methods'),accreditation:wfText(d.accreditation),role:'provider',status:'Pending',passwordHash:await passwordHash(d.password),recoveryHash:await wfHash(recoveryCode),createdAt:new Date().toISOString()};
   await db.batch([db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?)').bind('wfAccounts',id,JSON.stringify(a)),db.prepare('INSERT INTO rate_limits(id,attempts,locked_until) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET attempts=CASE WHEN locked_until<? THEN 1 ELSE attempts+1 END,locked_until=excluded.locked_until').bind(ip,1,now+900000,now)]);return wfJson({recoveryCode,message:'Provider application saved. Independent approval is required before uploads.'},201);
  }
  const valid=path==='activate'?a?.role==='verifier'&&a.status==='Invited'&&a.inviteExpires>now&&await wfHash(String(d.code||''))===a.inviteHash:path==='recover'?a&&await wfHash(String(d.code||''))===a.recoveryHash:await wfMatch(d.password,a?.passwordHash);
  if(!valid){const count=lock?.locked_until&&lock.locked_until<=now?1:(lock?.attempts||0)+1;await db.prepare('INSERT INTO rate_limits(id,attempts,locked_until) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET attempts=excluded.attempts,locked_until=excluded.locked_until').bind(lockId,count,count>=5?now+900000:0).run();return wfJson({error:'Details are incorrect or the code has expired.'},401);}
  await db.prepare('DELETE FROM rate_limits WHERE id=?').bind(lockId).run();
  if(path!=='login'){
   wfPassword(d.password);const recoveryCode=crypto.randomUUID()+crypto.randomUUID();a.passwordHash=await passwordHash(d.password);a.recoveryHash=await wfHash(recoveryCode);a.authVersion=(a.authVersion||0)+1;if(path==='activate'){a.status='Approved';delete a.inviteHash;}await wfSave(db,'wfAccounts',id,a);return wfJson({recoveryCode,message:'Account ready. Save your recovery code, then sign in.'});
  }
  const token=crypto.randomUUID()+crypto.randomUUID();await wfSave(db,'wfSessions',await wfHash(token),{accountId:id,expiresAt:now+28800000,authVersion:a.authVersion||0});return wfJson({ok:true},200,{'set-cookie':wfCookie(token,request)});
 }
 const token=(request.headers.get('cookie')||'').match(/(?:^|;\s*)r4w_partner=([^;]+)/)?.[1],session=token&&await wfGet(db,'wfSessions',await wfHash(token)),a=session&&await wfGet(db,'wfAccounts',session.accountId);
 if(!a||session.expiresAt<Date.now()||session.authVersion!==(a.authVersion||0))return wfJson({error:'Please sign in.'},401);
 if(path==='logout'&&request.method==='POST'){await db.prepare('DELETE FROM records WHERE kind=? AND id=?').bind('wfSessions',await wfHash(token)).run();return wfJson({ok:true},200,{'set-cookie':wfCookie('',request,true)});}
 if(path==='me')return wfJson({account:wfPublicAccount(a)});
 if(a.status!=='Approved')return wfJson({error:'Your account must be approved and active.'},403);
 if(path==='file'&&request.method==='GET'){
  const report=await wfGet(db,'wfReports',u.searchParams.get('id'));if(!report||a.role!=='verifier'&&report.providerId!==a.id)return wfJson({error:'Report not found'},404);const obj=await bucket?.get(report.objectKey);if(!obj)return wfJson({error:'File unavailable'},404);return new Response(obj.body,{headers:{'content-type':'application/pdf','content-disposition':'attachment; filename="laboratory-report.pdf"','cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"sandbox; default-src 'none'"}});
 }
 if(a.role==='provider'){
  if(path==='connections')return wfProviderConnections(request,db,a,d);
  if(path==='reports'&&request.method==='GET')return wfJson({reports:(await wfAll(db,'wfReports')).filter(r=>r.providerId===a.id).map(({objectKey,...r})=>r)});
  if(path!=='upload'||request.method!=='POST')return wfJson({error:'Not found'},404);
  if(!bucket)throw Error('Report storage unavailable.');
  if(Number(request.headers.get('content-length'))>6*1024*1024)throw Error('Maximum upload size is 6 MB.');
  const reader=request.body?.getReader();if(!reader)throw Error('Select a report.');let size=0,chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>6*1024*1024){await reader.cancel();throw Error('Maximum upload size is 6 MB.');}chunks.push(value);}const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  const form=await new Response(bytes,{headers:{'content-type':request.headers.get('content-type')}}).formData(),f=form.get('file');if(!f||typeof f.arrayBuffer!=='function'||f.size>5*1024*1024)throw Error('Select a PDF up to 5 MB.');const pdf=new Uint8Array(await f.arrayBuffer());if(new TextDecoder().decode(pdf.slice(0,5))!=='%PDF-')throw Error('A PDF report is required.');
  const clubId=wfNeed(form.get('clubId'),'Club'),club=(await wfAll(db,'clubs')).find(c=>c.id===clubId)||baseClubs.find(c=>c.id===clubId);if(!club||club.deleted)throw Error('Select an existing club.');
  const connection=await wfGet(db,'wfConnections',await wfHash(a.id+':'+clubId));if(connection?.status!=='Approved'||!await wfActiveClub(db,clubId))return wfJson({error:'This club must approve your lab connection before you can upload results.'},403);
  const collected=wfNeed(form.get('collectedAt'),'Collection time');if(!/(Z|[+-]\d{2}:\d{2})$/.test(collected))throw Error('Collection time must include a time zone.');if(!Number.isFinite(Date.parse(collected))||Date.parse(collected)>Date.now())throw Error('Use a valid past collection time.');
  const lat=Number(form.get('lat')),lng=Number(form.get('lng'));if(!form.get('lat')||!form.get('lng')||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)throw Error('Valid sampling coordinates are required.');
  const sampleId=wfNeed(form.get('sampleId'),'Sample ID'),parameter=wfNeed(form.get('parameter'),'Parameter'),unit=wfNeed(form.get('unit'),'Units'),raw=String(form.get('value')||'');if(!raw.trim()||!Number.isFinite(Number(raw))||Number(raw)<0)throw Error('Enter a non-negative numeric result.');
  const allowed={'E. coli':['CFU/100 mL','MPN/100 mL'],Enterococci:['CFU/100 mL','MPN/100 mL'],Temperature:['°C'],pH:['pH units'],Microcystis:['cells/mL'],'Raphidiopsis raciborskii':['cells/mL'],Microcystin:['µg/L'],Cylindrospermopsin:['µg/L']};if(!allowed[parameter]?.includes(unit))throw Error('Select units supported for this parameter.');
  if(form.get('scopeConfirmed')!=='on')throw Error('Confirm the test is within your approved scope.');
  const rows=(await wfAll(db,'wfReports')).filter(r=>r.providerId===a.id);if(rows.length>=500)throw Error('Provider report limit reached.');const earlier=rows.filter(r=>r.sampleId===sampleId&&r.parameter===parameter);if(earlier.some(r=>!['Changes requested','Rejected','Superseded'].includes(r.state)))throw Error('This sample and parameter already have a pending or accepted report. Ask the reviewer to return it before uploading a correction.');
  const id=crypto.randomUUID(),key='provider-reports/'+a.id+'/'+id+'.pdf';
  const report={id,providerId:a.id,providerName:a.name,providerType:a.verification.providerType,providerVerification:a.verification,clubId,clubName:club.name,sampleId,collectedAt:new Date(collected).toISOString(),lat,lng,collector:wfNeed(form.get('collector'),'Sample collector'),parameter,value:Number(raw),unit,method:wfNeed(form.get('method'),'Test method'),qualifier:wfText(form.get('qualifier')),objectKey:key,filename:wfText(f.name,180),submittedAt:new Date().toISOString(),state:'Pending review',checks:'Required fields and units checked; location applicability and report accuracy require review.'};
  await bucket.put(key,pdf,{httpMetadata:{contentType:'application/pdf'}});try{await db.batch([wfStatement(db,'wfReports',id,report),...earlier.map(r=>wfStatement(db,'wfReports',r.id,{...r,state:'Superseded',replacementId:id}))]);}catch(e){await bucket.delete(key);throw e;}return wfJson({ok:true,report:{...report,objectKey:undefined}},201);
 }
 if(a.role!=='verifier')return wfJson({error:'Verifier access required'},403);
 if(path==='queue'&&request.method==='GET')return wfJson({submissions:await wfAll(db,'wfSubmissions'),reports:(await wfAll(db,'wfReports')).map(({objectKey,...r})=>r)});
 const reviewerMembership=await db.prepare('SELECT request_id FROM club_members WHERE email=?').bind(a.email).first();
 let reviewerClub=null;if(reviewerMembership){const r=await db.prepare('SELECT data FROM requests WHERE id=?').bind(reviewerMembership.request_id).first();if(r)reviewerClub=JSON.parse(r.data).claimClubId||'club-'+reviewerMembership.request_id;}
 if(path==='report-review'&&request.method==='POST'){
  const r=await wfGet(db,'wfReports',d.id);if(!r)throw Error('Report not found.');if(r.state==='Superseded')throw Error('This report has been replaced. Review its replacement.');if(reviewerClub===r.clubId)throw Error('You cannot review your own club’s report.');const provider=await wfGet(db,'wfAccounts',r.providerId);if(r.providerId&&provider?.status!=='Approved')throw Error('Provider is no longer approved.');if(provider?.email===a.email||r.submittedBy===a.email||d.independent!==true)throw Error('Independent review is required.');
  if(!['Accepted','Changes requested','Rejected'].includes(d.decision))throw Error('Choose a decision.');const note=wfNeed(d.note,'Review explanation');
  if(d.decision==='Accepted'&&(d.sourceChecked!==true||d.locationChecked!==true||(!r.providerId&&d.labChecked!==true)))throw Error('Confirm original report, sampling-location and laboratory-identity checks.');
  r.state=d.decision;r.review={by:a.name,id:a.id,at:new Date().toISOString(),note};const actions=[wfStatement(db,'wfReports',r.id,r)];
  // Only exact, reviewed bacteria values enter the existing public status engine.
  if(d.decision==='Accepted'&&['E. coli','Enterococci'].includes(r.parameter)&&!r.qualifier){actions.push(wfStatement(db,'results','provider-'+r.id,{id:'provider-'+r.id,clubId:r.clubId,date:r.collectedAt,parameter:r.parameter,value:r.value,unit:r.unit,method:r.method,lab:r.providerName,provenance:(r.providerId?'Verified provider report':'Club report independently reviewed')+' · reviewed '+r.review.at,reportId:r.id}));}
  else actions.push(db.prepare('DELETE FROM records WHERE kind=? AND id=?').bind('results','provider-'+r.id));
  actions.push(wfStatement(db,'wfReportHistory',crypto.randomUUID(),r));await db.batch(actions);await wfAudit(db,a.id,'report '+d.decision,r.id);return wfJson({ok:true});
 }
 if(path==='review'&&request.method==='POST'){
  const s=await wfGet(db,'wfSubmissions',d.id);if(!s)throw Error('Submission not found.');if(reviewerClub===s.clubId)throw Error('You cannot review your own club’s scorecard.');if(s.version!==WQ_VERSION)throw Error('This submission uses a different rule version.');if(s.state!=='Pending')throw Error('This submission has already been reviewed.');const current=await wfGet(db,'wfEvents',s.eventId);if(current?.submissionId!==s.id||current.status!=='Submitted')throw Error('The club has started a newer revision. Review its latest submission.');
  if(s.submittedBy.toLowerCase()===a.email||d.independent!==true)throw Error('You cannot verify your own submission. Confirm that you are independent of this event.');
  const note=wfNeed(d.note,'Review explanation');if(!['publish','return'].includes(d.action))throw Error('Choose a review action.');
  let publication;
  if(d.action==='publish'){
   const region=wqRegion(d.region||s.region),decisions=wqValidateSteps(d.steps);publication={id:s.eventId,clubId:s.clubId,clubName:s.clubName,eventName:s.name,eventDate:s.date,region,regionalBonusStatus:"Pending updated team rules",version:WQ_VERSION,submissionId:s.id,verifiedAt:new Date().toISOString(),verifier:a.name,score:wqScore(decisions),requirements:WQ_TASKS.map(t=>({id:t.id,status:decisions[t.id].status})),publicNote:wfText(d.publicNote,500)};
   s.decisions=decisions;s.reviewedRegion=region;s.state='Verified';
  }else s.state='Changes requested';
  s.review={by:a.name,id:a.id,at:new Date().toISOString(),note};current.status=s.state;
  const actions=[db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?)').bind('wfReviewLocks',s.id,JSON.stringify({reviewer:a.id,at:s.review.at})),wfStatement(db,'wfSubmissions',s.id,s),wfStatement(db,'wfEvents',current.id,current)];if(publication)actions.push(wfStatement(db,'wfPublications',publication.id,publication));await db.batch(actions);await wfAudit(db,a.id,d.action+' scorecard',s.id);return wfJson({ok:true,publication});
 }
 if(path==='withdraw'&&request.method==='POST'){const p=await wfGet(db,'wfPublications',d.id);if(!p)throw Error('Publication not found.');const note=wfNeed(d.note,'Withdrawal explanation');await db.prepare('DELETE FROM records WHERE kind=? AND id=?').bind('wfPublications',p.id).run();await wfAudit(db,a.id,'withdraw: '+note,p.id);return wfJson({ok:true});}
 return wfJson({error:'Not found'},404);
}
