import {identity,origin,body,route,json,stripe,check} from '../../server/runtime.js';
import {PLANS,requireUuid} from '../../server/policy.js';
export default req=>route(req,'POST',async()=>{
 const site=origin(req),{db,user}=await identity(req),input=await body(req);
 const priceId={audit:process.env.STRIPE_PRICE_AUDIT,solo:process.env.STRIPE_PRICE_SOLO,agency:process.env.STRIPE_PRICE_AGENCY}[input.plan];
 if(!priceId) return json({error:'Choose a configured plan'},400);
 let unlock=null;
 if(input.auditId){
  if(input.plan!=='audit')return json({error:'Use a one-off purchase to unlock an existing audit'},400);
  unlock=requireUuid(input.auditId);
  const a=check(await db.from('audits').select('id,full_access,status,page_limit').eq('id',unlock).eq('account_id',user.id).maybeSingle());
  if(!a||a.full_access||a.status!=='complete'||a.page_limit>500)return json({error:'This audit cannot be unlocked'},403);
 }
 const billing=stripe(),price=await billing.prices.retrieve(priceId);
 if(!price.active||price.currency!=='usd'||price.unit_amount!==PLANS[input.plan].price||
 (input.plan==='audit'?!!price.recurring:(price.recurring?.interval!=='month'||price.recurring.interval_count!==1)))
  return json({error:'Stripe price does not match the configured offer'},503);
 let customer=check(await db.from('billing_customers').select('stripe_customer_id').eq('account_id',user.id).maybeSingle());
 if(!customer){
  const c=await billing.customers.create({email:user.email,metadata:{account_id:user.id}},{idempotencyKey:`pathworthy-customer-${user.id}`});
  check(await db.from('billing_customers').upsert({account_id:user.id,stripe_customer_id:c.id},{onConflict:'account_id',ignoreDuplicates:true}));
  customer=check(await db.from('billing_customers').select('stripe_customer_id').eq('account_id',user.id).single());
 }
 const session=await billing.checkout.sessions.create({customer:customer.stripe_customer_id,
  mode:input.plan==='audit'?'payment':'subscription',line_items:[{price:priceId,quantity:1}],
  metadata:{account_id:user.id,plan:input.plan,...(unlock?{unlock_audit_id:unlock}:{})},client_reference_id:user.id,
  ...(input.plan==='audit'?{}:{subscription_data:{metadata:{account_id:user.id,plan:input.plan}}}),
  success_url:`${site}/app/?checkout=returned`,cancel_url:`${site}/app/?checkout=cancelled`});
 return json({url:session.url}); // The redirect does NOT grant access.
});
export const config={path:'/api/checkout'};
