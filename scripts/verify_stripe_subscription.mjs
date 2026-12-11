/** Real sandbox subscription -> Stripe CLI -> signed HTTP webhook -> hosted DB. */
import Stripe from 'stripe';
import {createClient} from '@supabase/supabase-js';
import {readFile,writeFile} from 'node:fs/promises';
if(!process.env.STRIPE_SECRET_KEY?.startsWith('sk_test_')||process.env.SUPABASE_URL!=='https://knfhbsoxklqdlmkeltcc.supabase.co')throw Error('Only Pathworthy development and Stripe sandbox are supported.');
const stripe=new Stripe(process.env.STRIPE_SECRET_KEY),db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const state=JSON.parse(await readFile('.local/launch-verification.json','utf8'));
const check=r=>{if(r.error)throw r.error;return r.data;},must=(condition,message)=>{if(!condition)throw Error(message);};
const customer=check(await db.from('billing_customers').select('stripe_customer_id').eq('account_id',state.accountId).single()).stripe_customer_id;
const pm=await stripe.paymentMethods.create({type:'card',card:{token:'tok_visa'}});
await stripe.paymentMethods.attach(pm.id,{customer});
const sub=await stripe.subscriptions.create({customer,items:[{price:process.env.STRIPE_PRICE_SOLO}],default_payment_method:pm.id,payment_behavior:'error_if_incomplete',metadata:{account_id:state.accountId,plan:'solo'}});
try{
 must(!sub.livemode,'Live subscription unexpectedly created');
 let grant;
 for(let i=0;i<45;i++){
  grant=check(await db.from('allowances').select('*').eq('account_id',state.accountId).eq('subscription_id',sub.id).maybeSingle());
  if(grant)break;
  await new Promise(r=>setTimeout(r,2000));
 }
 must(grant&&grant.kind==='solo'&&grant.audit_limit===3&&grant.page_limit===1000,'Actual invoice.paid webhook did not fulfill the Solo subscription');
 const events=await stripe.events.list({type:'invoice.paid',limit:30});
 const event=events.data.find(e=>(typeof e.data.object.customer==='string'?e.data.object.customer:e.data.object.customer?.id)===customer&&e.data.object.parent?.subscription_details?.subscription===sub.id);
 must(event,'The real Stripe invoice event could not be found');
 const payload=JSON.stringify(event),signature=stripe.webhooks.generateTestHeaderString({payload,secret:process.env.STRIPE_WEBHOOK_SECRET});
 const delivered=await Promise.all(Array.from({length:5},()=>fetch('http://localhost:8888/api/stripe-webhook',{method:'POST',headers:{'Content-Type':'application/json','stripe-signature':signature},body:payload})));
 must(delivered.every(r=>r.status===200),'Concurrent duplicate delivery failed');
 const grants=check(await db.from('allowances').select('id').eq('subscription_id',sub.id));
 must(grants.length===1,'A duplicate delivery created another subscription allowance');
 const invoice=await stripe.invoices.retrieve(typeof sub.latest_invoice==='string'?sub.latest_invoice:sub.latest_invoice.id);
 must(invoice.status==='paid'&&invoice.amount_paid===2900&&!invoice.livemode,'Sandbox invoice was not paid for the agreed amount');
 await writeFile('.local/stripe-fulfillment-verification.json',JSON.stringify({completedAt:new Date().toISOString(),sandbox:true,accountId:state.accountId,subscriptionId:sub.id,invoiceId:invoice.id,eventId:event.id,paidCents:invoice.amount_paid,allowances:1,duplicateDeliveries:5,actualStripeDelivery:true,subscriptionCleanup:'cancelled after verification; paid period allowance retained',oneOffCheckout:'pending browser completion',liveMoneyCharged:false},null,2));
 console.log('Actual sandbox invoice payment and signed webhook fulfillment passed; five concurrent replays produced one allowance. No live money charged.');
}finally{await stripe.subscriptions.cancel(sub.id,{invoice_now:false,prorate:false});}
