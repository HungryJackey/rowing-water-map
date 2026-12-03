import {workflowMember} from './workflow-api.js';
import {SCORECARD_VERSION,scorecardTasks,scorecardProgress} from './scorecard.js';
import {nearbyPublicStations} from './public-matches.js';
import {sourceLinkAction} from './source-links.js';
import {gaugeData} from './services.js';
import {clubReportApi} from './reports.js';
import {passwordHash,validateRecord,readRecords} from './platform.js';
const memberJson=(d,status=200,headers={})=>Response.json(d,{status,headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff',...headers}});
const memberEmail=v=>String(v||'').trim().toLowerCase();
async function memberDigest(v){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)))].map(n=>n.toString(16).padStart(2,'0')).join('');}
function memberPassword(p){if(typeof p!=='string'||p.length<8||p.length>128)throw Error('Use a password of 8–128 characters.');}
async function memberMatch(p,h){if(typeof p!=='string'||p.length>256||!h)return false;const b=await passwordHash(p,h.split(':')[2]);let diff=b.length^h.length;for(let i=0;i<b.length;i++)diff|=b.charCodeAt(i)^h.charCodeAt(i);return diff===0;}
function memberCookie(token,request,remove=false){return `r4w_club=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${remove?0:28800}${new URL(request.url).protocol==='https:'?'; Secure':''}`;}
export async function prepareMember(db,d,requestId){
 // Legacy request clients can still submit; only the new account form creates credentials.
 if(!d.password)return {statements:[]};memberPassword(d.password);
 if(d.password!==d.confirmPassword)throw Error('Passwords do not match.');
 const email=memberEmail(d.contactEmail);
 if(await db.prepare('SELECT id FROM club_members WHERE email=?').bind(email).first())throw Error('An account already uses this email. Sign in or use your recovery code.');
 const recoveryCode=crypto.randomUUID()+crypto.randomUUID();
 return {recoveryCode,statements:[db.prepare('INSERT INTO club_members(id,email,request_id,password_hash,recovery_hash) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),email,requestId,await passwordHash(d.password),await memberDigest(recoveryCode))]};
}
export async function memberApi(request,db,bucket){
 const path=new URL(request.url).pathname.split('/').pop(),now=Date.now();
 let d={};if(request.method==='POST'&&path!=='report'){const raw=await request.text();if(raw.length>24000)throw Error('Request too large');d=JSON.parse(raw);}
 if(path==='accept-invite'&&request.method==='POST'){
  memberPassword(d.password);const email=memberEmail(d.email),id=await memberDigest(String(d.code||''));
  const row=await db.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind('clubInvites',id).first(),invite=row&&JSON.parse(row.data);
  if(!invite||invite.email!==email||invite.expiresAt<now||invite.used)throw Error('Invitation is invalid or expired.');
  if(await db.prepare('SELECT id FROM club_members WHERE email=?').bind(email).first())throw Error('This email already has an account.');
  const parent=await db.prepare('SELECT * FROM requests WHERE id=? AND status=?').bind(invite.requestId,'Approved').first();if(!parent)throw Error('Club membership is no longer active.');
  const recoveryCode=crypto.randomUUID()+crypto.randomUUID(),memberId=crypto.randomUUID();invite.used=true;
  await db.batch([db.prepare('INSERT INTO club_members(id,email,request_id,password_hash,recovery_hash) VALUES(?,?,?,?,?)').bind(memberId,email,invite.requestId,await passwordHash(d.password),await memberDigest(recoveryCode)),db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?)').bind('clubAccess',memberId,JSON.stringify({role:'contributor',active:true})),db.prepare('UPDATE records SET data=? WHERE kind=? AND id=?').bind(JSON.stringify(invite),'clubInvites',id)]);
  return memberJson({ok:true,recoveryCode});
 }
 if(['login','recover'].includes(path)&&request.method==='POST'){
  const email=memberEmail(d.email),lockId='member-auth:'+await memberDigest(email),lock=await db.prepare('SELECT * FROM rate_limits WHERE id=?').bind(lockId).first();
  if(lock?.locked_until>now)return memberJson({error:'Too many attempts. Try again in 15 minutes.'},429);
  const account=await db.prepare('SELECT * FROM club_members WHERE email=?').bind(email).first();
  const valid=path==='login'?await memberMatch(d.password,account?.password_hash):account&&typeof d.recoveryCode==='string'&&await memberDigest(d.recoveryCode.trim())===account.recovery_hash;
  if(!valid){const attempts=lock?.locked_until&&lock.locked_until<=now?1:(lock?.attempts||0)+1;await db.prepare('INSERT INTO rate_limits(id,attempts,locked_until) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET attempts=excluded.attempts,locked_until=excluded.locked_until').bind(lockId,attempts,attempts>=5?now+900000:0).run();return memberJson({error:'Sign-in details are incorrect.'},401);}
  if(path==='recover'){
   memberPassword(d.newPassword);const recoveryCode=crypto.randomUUID()+crypto.randomUUID();
   await db.batch([db.prepare('UPDATE club_members SET password_hash=?,recovery_hash=? WHERE id=?').bind(await passwordHash(d.newPassword),await memberDigest(recoveryCode),account.id),db.prepare('DELETE FROM member_sessions WHERE member_id=?').bind(account.id),db.prepare('DELETE FROM rate_limits WHERE id=?').bind(lockId)]);
   return memberJson({ok:true,recoveryCode},200,{'set-cookie':memberCookie('',request,true)});
  }
  await db.prepare('DELETE FROM rate_limits WHERE id=?').bind(lockId).run();
  const token=crypto.randomUUID()+crypto.randomUUID();await db.prepare('INSERT INTO member_sessions(id,member_id,expires_at) VALUES(?,?,?)').bind(await memberDigest(token),account.id,now+28800000).run();
  return memberJson({ok:true},200,{'set-cookie':memberCookie(token,request)});
 }
 const token=(request.headers.get('cookie')||'').match(/(?:^|;\s*)r4w_club=([^;]+)/)?.[1];
 const session=token&&await db.prepare('SELECT * FROM member_sessions WHERE id=? AND expires_at>?').bind(await memberDigest(token),now).first();
 if(!session)return memberJson({error:'Please sign in to your club account.'},401);
 const account=await db.prepare('SELECT * FROM club_members WHERE id=?').bind(session.member_id).first();
 if(!account)return memberJson({error:'Account unavailable.'},401);
 const accessRow=await db.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind('clubAccess',account.id).first(),access=accessRow?JSON.parse(accessRow.data):{role:'manager',active:true};if(!access.active)return memberJson({error:'Your club access has been revoked.'},403);
 if(path==='logout'&&request.method==='POST'){await db.prepare('DELETE FROM member_sessions WHERE id=?').bind(await memberDigest(token)).run();return memberJson({ok:true},200,{'set-cookie':memberCookie('',request,true)});}
 if(path==='password'&&request.method==='POST'){
  if(!await memberMatch(d.currentPassword,account.password_hash))return memberJson({error:'Current password is incorrect.'},400);memberPassword(d.newPassword);
  await db.batch([db.prepare('UPDATE club_members SET password_hash=? WHERE id=?').bind(await passwordHash(d.newPassword),account.id),db.prepare('DELETE FROM member_sessions WHERE member_id=?').bind(account.id)]);
  return memberJson({ok:true},200,{'set-cookie':memberCookie('',request,true)});
 }
 const application=await db.prepare('SELECT * FROM requests WHERE id=?').bind(account.request_id).first();
 const clubId=(application&&JSON.parse(application.data).claimClubId)||'club-'+account.request_id,raw=await db.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind('clubs',clubId).first(),club=raw?JSON.parse(raw.data):null;
 const approved=application?.status==='Approved'&&club&&!club.deleted;
 if(path==='me'&&request.method==='GET')return memberJson({email:account.email,memberRole:access.role,status:approved?'Approved':application?.status==='Approved'?'Inactive':application?.status||'Inactive',club:approved?club:null,name:application?JSON.parse(application.data).clubName:'Club',results:approved?(await readRecords(db,'results')).filter(r=>r.clubId===clubId):[]});
 if(!approved)return memberJson({error:'Your club must be approved and active before submitting results.'},403);
 if(path==='report-visibility'){
  if(request.method==='POST'){
   if(access.role!=='manager'||d.clubId&&d.clubId!==clubId)return memberJson({error:'Only your club manager can change your club’s report visibility.'},403);
   if(typeof d.hideResults!=='boolean')return memberJson({error:'Choose public or private.'},400);
   await db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('reportVisibility',clubId,JSON.stringify({clubId,hideResults:d.hideResults,updatedAt:new Date().toISOString(),updatedBy:account.email})).run();
  }else if(request.method!=='GET')return memberJson({error:'Method not allowed'},405);
  const saved=await db.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind('reportVisibility',clubId).first();
  return memberJson({hideResults:saved?JSON.parse(saved.data).hideResults===true:false,canManage:access.role==='manager'});
 }
 if(path==='team'){
  if(access.role!=='manager')return memberJson({error:'Only the club manager can manage invitations.'},403);
  if(request.method==='POST'){
   if(d.action==='invite'){
    const email=memberEmail(d.email);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email.');
    if(await db.prepare('SELECT id FROM club_members WHERE email=?').bind(email).first())throw Error('This email already has an account.');
    const code=crypto.randomUUID()+crypto.randomUUID();await db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?)').bind('clubInvites',await memberDigest(code),JSON.stringify({email,requestId:account.request_id,expiresAt:now+7*86400000,used:false})).run();return memberJson({code,email});
   }
   if(d.action!=='revoke')throw Error('Choose an action.');const target=await db.prepare('SELECT * FROM club_members WHERE id=? AND request_id=?').bind(d.id,account.request_id).first();
   if(!target||target.id===account.id)throw Error('Choose an invited member of your club.');
   await db.batch([db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('clubAccess',target.id,JSON.stringify({role:'contributor',active:false})),db.prepare('DELETE FROM member_sessions WHERE member_id=?').bind(target.id)]);
  }
  const members=(await db.prepare('SELECT id,email FROM club_members WHERE request_id=?').bind(account.request_id).all()).results;return memberJson({members:await Promise.all(members.map(async m=>{const r=await db.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind('clubAccess',m.id).first();return {...m,...(r?JSON.parse(r.data):{role:'manager',active:true})};}))});
 }
 const wf=await workflowMember(request,db,{...account,memberRole:access.role},club,d);if(wf)return wf;
 if(path==='public-selection'){
  if(request.method==='POST'){
   if(d.clubId&&d.clubId!==clubId)return memberJson({error:'Only your own club may be updated.'},403);
   if(!['keep','replace','flag'].includes(d.action))return memberJson({error:'Choose a valid action.'},400);
   const note=String(d.note||'').trim();if(note.length>1000)return memberJson({error:'Limit the explanation to 1,000 characters.'},400);
   const candidates=nearbyPublicStations(club,await readRecords(db,'publicImports'));
   if(d.action==='replace'&&!candidates.some(s=>s.key===d.stationKey))return memberJson({error:'Choose a current nearby station from the list.'},400);
   if(d.action==='flag'&&!note)return memberJson({error:'Describe the location mismatch.'},400);
   const record={clubId,action:d.action,stationKey:d.action==='replace'?d.stationKey:null,note,updatedAt:new Date().toISOString()};
   await db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('publicSelections',clubId,JSON.stringify(record)).run();
  }else if(request.method!=='GET')return memberJson({error:'Method not allowed'},405);
  return memberJson({selection:(await readRecords(db,'publicSelections')).find(s=>s.clubId===clubId)||null});
 }
 if(path==='scorecard-events'){
  if(request.method==='POST'){
   if(d.clubId&&d.clubId!==clubId)return memberJson({error:'Only your own club may be updated.'},403);
   const all=(await readRecords(db,'scorecardEvents')).filter(r=>r.clubId===clubId);
   if(d.action==='create'){
    const name=String(d.name||'').trim(),date=String(d.date||'');
    if(!name||name.length>120||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return memberJson({error:'Enter a regatta name and valid event date.'},400);
    if(all.length>=50)return memberJson({error:'This club has reached the limit of 50 event checklists.'},400);
    const event={id:crypto.randomUUID(),clubId,name,date,version:SCORECARD_VERSION,steps:{},updatedAt:new Date().toISOString()};
    await db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?)').bind('scorecardEvents',event.id,JSON.stringify(event)).run();
    return memberJson({event,progress:scorecardProgress(event.steps),selfReported:true},201);
   }
   const event=all.find(r=>r.id===d.id);if(!event)return memberJson({error:'Event checklist not found for your club.'},404);
   if(d.action!=='step'||!scorecardTasks().some(t=>t.id===d.step)||typeof d.done!=='boolean'||typeof d.evidence!=='string'||d.evidence.length>1500)return memberJson({error:'Choose a valid task and keep evidence notes within 1,500 characters.'},400);
   event.steps[d.step]={done:d.done,evidence:d.evidence.trim(),updatedAt:new Date().toISOString()};event.updatedAt=new Date().toISOString();
   await db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('scorecardEvents',event.id,JSON.stringify(event)).run();
   return memberJson({event,progress:scorecardProgress(event.steps),selfReported:true});
  }
  if(request.method!=='GET')return memberJson({error:'Method not allowed'},405);
  return memberJson({events:(await readRecords(db,'scorecardEvents')).filter(r=>r.clubId===clubId),version:SCORECARD_VERSION,selfReported:true});
 }
 if(path==='tier-checklist'){
  const keys=['dock','roles','sources','lab','schedule','kit','practice','publish'];
  if(request.method==='POST'){
   if(d.clubId&&d.clubId!==clubId)return memberJson({error:'You can only update your own club checklist.'},403);
   if(!keys.includes(d.step)||typeof d.done!=='boolean')return memberJson({error:'Choose a valid checklist step.'},400);
   await db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('tierChecklist',clubId+':'+d.step,JSON.stringify({clubId,step:d.step,done:d.done,updatedAt:new Date().toISOString()})).run();
  }else if(request.method!=='GET')return memberJson({error:'Method not allowed'},405);
  return memberJson({steps:(await readRecords(db,'tierChecklist')).filter(r=>r.clubId===clubId),selfReported:true});
 }
 if(path==='source-links')return sourceLinkAction(request,db,club,d);
 if(path==='sources'&&request.method==='GET'){const saved=await db.prepare('SELECT data FROM records WHERE kind=? AND id=?').bind('connections',clubId).first();return memberJson({connection:saved?JSON.parse(saved.data):null});}
 if(path==='sources'&&request.method==='POST'){
  if(d.clubId&&d.clubId!==clubId)return memberJson({error:'You can only connect sources for your own club.'},403);
  if(!['nearest','selected'].includes(d.mode))throw Error('Choose a station option.');
  let station=null;
  if(d.mode==='selected'){
   if(d.confirmed!==true)throw Error('Confirm that you checked the station location.');
   if(!/^USGS-\d{8,15}$/.test(d.stationId||''))throw Error('Choose a USGS station.');
   const reading=await gaugeData(club.lat,club.lng,String(d.stationId||''));
   if(reading.distanceKm>50||!reading.station||(!reading.temperature&&!reading.flow))throw Error('Choose a reporting station within 50 km of your dock.');
   station={id:reading.station,name:reading.name,distanceKm:reading.distanceKm};
  }
  const connection={id:clubId,clubId,rainfall:'open-meteo',mode:d.mode,station,updatedAt:new Date().toISOString()};
  await db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind('connections',clubId,JSON.stringify(connection)).run();
  return memberJson({ok:true,connection});
 }
 if(path==='reports'||path==='report')return await clubReportApi(request,db,bucket,account.id,clubId);
 if(path==='result'&&request.method==='POST'){
  if(d.clubId&&d.clubId!==clubId)return memberJson({error:'You can only submit results for your own club.'},403);
  if(d.confirmed!==true)throw Error('Confirm the result matches the laboratory report and your approved dock.');
  if(!['fresh','brackish','salt'].includes(club.waterType)||club.testing==='none')throw Error('Your approved club needs a known water type and testing program before submitting results.');
  const reportId=String(d.reportId||'').trim(),sampleId=String(d.sampleId||'').trim();if(!reportId||!sampleId||reportId.length>200||sampleId.length>200)throw Error('Report and sample identifiers are required (up to 200 characters).');
  if(d.parameter!==(club.waterType==='fresh'?'E. coli':'Enterococci'))throw Error('The test must match your approved water type.');
  if(!['number','string'].includes(typeof d.value)||!/^\d+(\.\d+)?$/.test(String(d.value)))throw Error('Enter an exact numerical result. Qualified results such as < or > are not supported yet.');
  const result=validateRecord('results',{...d,clubId},crypto.randomUUID());
  const fingerprint=await memberDigest(JSON.stringify([clubId,result.lab.toLowerCase(),reportId.toLowerCase(),sampleId.toLowerCase(),result.parameter]));
  if(await db.prepare('SELECT fingerprint FROM member_submissions WHERE fingerprint=?').bind(fingerprint).first())return memberJson({error:'This report/sample result has already been submitted.'},409);
  const reportFileId=String(d.reportFileId||'');const file=await db.prepare('SELECT * FROM club_reports WHERE id=? AND club_id=?').bind(reportFileId,clubId).first();if(!file)return memberJson({error:'Attach an original PDF uploaded by your club before submitting for review.'},400);
  const record={...result,reportId,sampleId,...(reportFileId?{reportFileId}:{}),provenance:'Club submitted',submittedAt:new Date().toISOString()};
  await db.batch([db.prepare('INSERT INTO member_submissions(fingerprint,member_id,result_id,created_at) VALUES(?,?,?,?)').bind(fingerprint,account.id,result.id,record.submittedAt),db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?)').bind('wfReports',result.id,JSON.stringify({...record,providerId:null,providerName:result.lab,providerType:'Club-uploaded report · laboratory identity not yet verified',providerVerification:{scope:'Reviewer must independently verify the laboratory and method'},submittedBy:account.email,clubName:club.name,collectedAt:result.date,lat:club.lat,lng:club.lng,collector:'Club confirms approved dock; verify report details',objectKey:file.object_key,filename:file.filename,state:'Pending review'}))]);
  return memberJson({ok:true,record,status:'Pending review'},201);
 }
 return memberJson({error:'Not found'},404);
}
