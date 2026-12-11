import {identity,origin,body,route,json,check} from '../../server/runtime.js';
import {validateAuditInput,requireUuid} from '../../server/policy.js';
export default req=>route(req,'POST',async()=>{
 origin(req);const {db,user}=await identity(req);
 if(process.env.AUDIT_RUNNER_ENABLED!=='true')return json({error:'Hosted scanning is not enabled yet'},503);
 if(process.env.TRIAL_EMAIL_ALLOWLIST && !process.env.TRIAL_EMAIL_ALLOWLIST.split(',').map(x=>x.trim().toLowerCase()).includes(user.email?.toLowerCase()))return json({error:'This private trial is by invitation only'},403);
 const input=await body(req),audit=validateAuditInput(input),key=requireUuid(input.requestKey);
 const {data,error}=await db.rpc('reserve_audit',{p_account:user.id,p_url:audit.url,p_pages:audit.pageLimit,p_request:key});
 if(error){if(error.message.includes('No allowance'))return json({error:'Your current allowance does not cover this scan'},402);throw error;}
 return json({id:data,status:'queued'},202);
});
export const config={path:'/api/audits'};
