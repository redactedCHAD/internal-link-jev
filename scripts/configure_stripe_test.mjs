/** Idempotent TEST-mode product/price setup. Run with node --env-file=.env. */
import Stripe from 'stripe';
import {readFile,writeFile} from 'node:fs/promises';
const key=process.env.STRIPE_SECRET_KEY;
if(!key?.startsWith('sk_test_'))throw Error('Set a sandbox sk_test_ key in .env first. Live and organization-wide keys are refused.');
const stripe=new Stripe(key,{maxNetworkRetries:2}),values={};
for(const plan of [{name:'One-off audit',code:'AUDIT',amount:3900},{name:'Solo',code:'SOLO',amount:2900,monthly:true},{name:'Agency',code:'AGENCY',amount:7900,monthly:true}]){
 const lookup=`pathworthy_${plan.code.toLowerCase()}_v1`;
 const matches=await stripe.prices.list({lookup_keys:[lookup],active:true,limit:10});
 let price=matches.data[0];
 if(!price){
  const product=await stripe.products.create({name:`Pathworthy ${plan.name}`,metadata:{pathworthy_plan:plan.code.toLowerCase()}},{idempotencyKey:`pathworthy-product-${lookup}`});
  price=await stripe.prices.create({product:product.id,currency:'usd',unit_amount:plan.amount,lookup_key:lookup,...(plan.monthly?{recurring:{interval:'month'}}:{})},{idempotencyKey:`pathworthy-price-${lookup}`});
 }
 if(price.livemode||price.currency!=='usd'||price.unit_amount!==plan.amount||Boolean(price.recurring)!==Boolean(plan.monthly)||(plan.monthly&&price.recurring.interval!=='month'))throw Error(`Existing ${plan.name} price differs from the agreed offer`);
 values[`STRIPE_PRICE_${plan.code}`]=price.id;
 console.log(`${plan.name}: test price ready (${price.id}).`);
}
const configs=await stripe.billingPortal.configurations.list({limit:100});
let portal=configs.data.find(c=>c.active&&c.metadata?.pathworthy==='test-v1');
if(!portal)portal=await stripe.billingPortal.configurations.create({metadata:{pathworthy:'test-v1'},features:{customer_update:{enabled:false},invoice_history:{enabled:true},payment_method_update:{enabled:true},subscription_cancel:{enabled:true,mode:'at_period_end'},subscription_update:{enabled:false}}},{idempotencyKey:'pathworthy-test-portal-v1'});
values.STRIPE_PORTAL_CONFIGURATION=portal.id;
let text=await readFile('.env','utf8');
for(const [name,value] of Object.entries(values)){const re=new RegExp(`^${name}=.*$`,'m');text=re.test(text)?text.replace(re,`${name}=${value}`):text+`\n${name}=${value}`;}
await writeFile('.env',text,{mode:0o600});console.log('Test prices and restricted portal saved. No payment was made and no key was printed.');
