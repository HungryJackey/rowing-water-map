const reportJson=(d,status=200)=>Response.json(d,{status,headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
const reportMetadata=r=>({id:r.id,filename:r.filename,bytes:r.bytes,createdAt:r.created_at,status:'Stored — values not extracted'});
export async function clubReportApi(request,db,bucket,memberId,clubId){
 const u=new URL(request.url),path=u.pathname.split('/').pop();
 if(!bucket)return reportJson({error:'PDF storage is unavailable. No file was saved.'},503);
 if(path==='reports'&&request.method==='GET')return reportJson({reports:(await db.prepare('SELECT * FROM club_reports WHERE club_id=? ORDER BY created_at DESC').bind(clubId).all()).results.map(reportMetadata)});
 if(path==='report'&&request.method==='GET'){
  const row=await db.prepare('SELECT * FROM club_reports WHERE id=? AND club_id=?').bind(u.searchParams.get('id')||'',clubId).first();if(!row)return reportJson({error:'Report not found.'},404);
  const object=await bucket.get(row.object_key);if(!object)return reportJson({error:'Report file unavailable.'},404);
  return new Response(object.body,{headers:{'content-type':'application/pdf','content-disposition':`attachment; filename="lab-report.pdf"; filename*=UTF-8''${encodeURIComponent(row.filename)}`,'cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"sandbox; default-src 'none'"}});
 }
 if(path==='report'&&request.method==='POST'){
  const max=5*1024*1024;
  if(request.headers.get('content-type')?.split(';')[0]!=='application/pdf')return reportJson({error:'Upload a PDF file.'},400);
  let name;try{name=decodeURIComponent(request.headers.get('x-file-name')||'');}catch{return reportJson({error:'Invalid filename.'},400);}
  name=name.replace(/[\x00-\x1f\x7f/\\]/g,'_').slice(0,180);if(!/\.pdf$/i.test(name))return reportJson({error:'Choose a file ending in .pdf.'},400);
  if(Number(request.headers.get('content-length'))>max)return reportJson({error:'PDF must be 5 MB or smaller.'},413);
  const quota=await db.prepare('SELECT COUNT(*) AS total FROM club_reports WHERE club_id=?').bind(clubId).first();if(quota.total>=50)return reportJson({error:'This club has reached the current limit of 50 reports.'},429);
  if(!request.body)return reportJson({error:'Choose a PDF file.'},400);
  const reader=request.body.getReader(),chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();return reportJson({error:'PDF must be 5 MB or smaller.'},413);}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')return reportJson({error:'This file does not have a PDF header.'},400);
  const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
  const existing=await db.prepare('SELECT * FROM club_reports WHERE club_id=? AND sha256=?').bind(clubId,sha).first();if(existing)return reportJson({report:reportMetadata(existing),duplicate:true});
  const id=crypto.randomUUID(),key='club-reports/'+clubId+'/'+id+'.pdf',created=new Date().toISOString();
  try{await bucket.put(key,bytes,{httpMetadata:{contentType:'application/pdf'}});}catch{return reportJson({error:'Upload failed. Please try again.'},503);}
  try{await db.prepare('INSERT INTO club_reports(id,club_id,member_id,object_key,filename,bytes,sha256,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(id,clubId,memberId,key,name,size,sha,created).run();}catch{await bucket.delete(key);return reportJson({error:'Could not save the report record. Please retry.'},503);}
  return reportJson({report:reportMetadata({id,filename:name,bytes:size,created_at:created})},201);
 }
 return reportJson({error:'Not found'},404);
}
