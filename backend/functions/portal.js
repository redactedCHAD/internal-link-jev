import {identity,origin,route,json,stripe,check} from '../../server/runtime.js';
export default req=>route(req,'POST',async()=>{
 const site=origin(req),{db,user}=await identity(req);
 const customer=check(await db.from('billing_customers').select('stripe_customer_id').eq('account_id',user.id).maybeSingle());
 if(!customer)return json({error:'No billing account yet'},404);
 if(!process.env.STRIPE_PORTAL_CONFIGURATION)return json({error:'Billing portal is not configured'},503);
 const portal=await stripe().billingPortal.sessions.create({configuration:process.env.STRIPE_PORTAL_CONFIGURATION,customer:customer.stripe_customer_id,return_url:`${site}/app/`});
 return json({url:portal.url});
});
export const config={path:'/api/billing-portal'};
