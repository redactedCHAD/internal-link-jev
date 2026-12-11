import {admin,stripe,json,check} from '../../server/runtime.js';
import {planFromPrice} from '../../server/policy.js';
export default async req=>{
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const signature=req.headers.get('stripe-signature');
 if(!signature||!process.env.STRIPE_WEBHOOK_SECRET)return json({error:'Webhook not configured or signature missing'},400);
 let event;
 try{event=stripe().webhooks.constructEvent(await req.text(),signature,process.env.STRIPE_WEBHOOK_SECRET);}
 catch{return json({error:'Invalid webhook signature'},400);}
 try{
  const db=admin(),billing=stripe(),object=event.data.object;
  if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
   // Retrieve current Stripe state. Subscription credits are issued by invoice.paid.
   const session=await billing.checkout.sessions.retrieve(object.id,{expand:['line_items']});
   if(session.mode!=='payment'||session.payment_status!=='paid')return json({received:true});
   const price=session.line_items?.data?.[0]?.price;
   if(price?.id!==process.env.STRIPE_PRICE_AUDIT||price.unit_amount!==3900||session.currency!=='usd'||session.amount_total!==3900||session.line_items?.data?.length!==1||session.line_items.data[0].quantity!==1)throw Error('Unknown one-off price or payment amount');
   const owner=check(await db.from('billing_customers').select('account_id').eq('stripe_customer_id',typeof session.customer==='string'?session.customer:session.customer.id).single());
   if(owner.account_id!==session.metadata.account_id)throw Error('Customer metadata mismatch');
   check(await db.rpc('grant_payment',{p_event:event.id,p_type:event.type,p_account:owner.account_id,
    p_source:`checkout:${session.id}`,p_kind:'audit',p_subscription:null,p_start:new Date().toISOString(),p_end:null,p_unlock:session.metadata.unlock_audit_id||null}));
  }
  if(event.type==='invoice.paid'){
   const invoice=await billing.invoices.retrieve(object.id);
   // Trial/zero-dollar invoices grant no paid allowance. Free previews are separate.
   if(invoice.status!=='paid'||invoice.amount_paid<=0)return json({received:true});
   const customerId=typeof invoice.customer==='string'?invoice.customer:invoice.customer.id;
   const owner=check(await db.from('billing_customers').select('account_id').eq('stripe_customer_id',customerId).single());
   // Stripe's current API puts subscription details under parent. Older events
   // may use subscription, but the invoice is retrieved through the pinned SDK.
   const subscriptionId=invoice.parent?.subscription_details?.subscription;
   if(!subscriptionId)return json({received:true});
   const sub=await billing.subscriptions.retrieve(typeof subscriptionId==='string'?subscriptionId:subscriptionId.id);
   const items=sub.items.data;if(items.length!==1)throw Error('Unsupported multi-item subscription');
   const plan=planFromPrice(items[0].price.id);if(!plan)throw Error('Unknown subscription price');
   if(sub.metadata.account_id!==owner.account_id)throw Error('Subscription account mismatch');
   const lines=await billing.invoices.listLineItems(invoice.id,{limit:100});
   const line=lines.data.find(l=>l.pricing?.price_details?.price===items[0].price.id);
   if(!line?.period||lines.has_more)throw Error('Invoice period could not be established');
   // One grant per subscription PERIOD, even if multiple paid invoices arrive.
   // No mid-cycle switching/prorations in the initial portal configuration.
   check(await db.rpc('grant_payment',{p_event:event.id,p_type:event.type,p_account:owner.account_id,
    p_source:`period:${sub.id}:${line.period.start}`,p_kind:plan,p_subscription:sub.id,
    p_start:new Date(line.period.start*1000).toISOString(),p_end:new Date(line.period.end*1000).toISOString(),p_unlock:null}));
  }
  return json({received:true});
 }catch(e){console.error('Stripe fulfillment failed:',event.id,e.message);return json({error:'Fulfillment failed; retry required'},500);}
};
export const config={path:'/api/stripe-webhook'};
