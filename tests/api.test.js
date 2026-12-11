import {test} from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {validateAuditInput,planFromPrice} from '../server/policy.js';
import download from '../backend/functions/download.js';
import checkout from '../backend/functions/checkout.js';
import webhook from '../backend/functions/stripe-webhook.js';
test('audit input rejects credentials, private IP literals and non-HTTPS schemes',()=>{
 for(const url of ['http://example.com','https://127.0.0.1','https://localhost','https://name:password@example.com','file:///etc/passwd'])assert.throws(()=>validateAuditInput({url,pageLimit:100}));
 assert.deepEqual(validateAuditInput({url:'https://distropixel.com/#x',pageLimit:100}),{url:'https://distropixel.com/',pageLimit:100});
});
test('unknown Stripe prices cannot select a paid plan',()=>{assert.equal(planFromPrice('unknown',{STRIPE_PRICE_SOLO:'price_solo'}),null);assert.equal(planFromPrice('price_solo',{STRIPE_PRICE_SOLO:'price_solo'}),'solo');});
test('file and checkout APIs reject anonymous requests before any storage or Stripe call',async()=>{
 process.env.APP_ORIGIN='http://localhost:8888';
 for(const handler of [download,checkout]){
  const response=await handler(new Request('http://localhost:8888/api',{method:'POST',headers:{origin:'http://localhost:8888','Content-Type':'application/json'},body:'{}'}));assert.equal(response.status,401);
 }
});
test('webhook signature is mandatory and tampering is rejected',async()=>{
 process.env.STRIPE_SECRET_KEY='sk_test_scaffold';process.env.STRIPE_WEBHOOK_SECRET='whsec_scaffold';
 assert.equal((await webhook(new Request('http://localhost/api',{method:'POST',body:'{}'}))).status,400);
 const stripe=new Stripe('sk_test_scaffold'),payload=JSON.stringify({id:'evt_unit',type:'unhandled.example',data:{object:{}}});
 const signature=stripe.webhooks.generateTestHeaderString({payload,secret:'whsec_scaffold'});
 assert.equal((await webhook(new Request('http://localhost/api',{method:'POST',headers:{'stripe-signature':signature},body:payload+' '}))).status,400);
});
