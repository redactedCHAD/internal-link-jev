import {identity,origin,body,route,json,check} from '../../server/runtime.js';
import {requireUuid} from '../../server/policy.js';
export default req=>route(req,'POST',async()=>{
 origin(req);const {db,user}=await identity(req),input=await body(req),id=requireUuid(input.artifactId);
 const file=check(await db.from('audit_artifacts').select('id,audit_id,object_path,filename').eq('id',id).maybeSingle());
 if(!file)return json({error:'File not found'},404);
 const audit=check(await db.from('audits').select('id,full_access,status').eq('id',file.audit_id).eq('account_id',user.id).maybeSingle());
 if(!audit?.full_access||audit.status!=='complete')return json({error:'File not found'},404);
 const signed=check(await db.storage.from('audit-outputs').createSignedUrl(file.object_path,60,{download:file.filename}));
 return json({url:signed.signedUrl,expiresIn:60});
});
export const config={path:'/api/download'};
