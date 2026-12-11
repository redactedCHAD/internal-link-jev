/** Real Supabase integration test. Hosted execution requires an explicit project ref.
 * QA accounts and the imported fixture are retained for inspection. No Stripe/model calls.
 */
import {createClient} from '@supabase/supabase-js';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import Stripe from 'stripe';
import download from '../backend/functions/download.js';
const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,pub=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const args=process.argv.slice(2),project=args.length===2&&args[0]==='--project-ref'?args[1]:null;
if(args.length&&!project)throw Error('Usage: npm run verify:accounts [-- --project-ref <development-project-ref>]');
if(!url||!key||!pub)throw Error('Configure Supabase server and browser credentials first.');
const endpoint=new URL(url),local=['127.0.0.1','localhost'].includes(endpoint.hostname);
if(project){
 if(!/^[a-z]{20}$/.test(project)||endpoint.origin!==`https://${project}.supabase.co`)throw Error('The explicit development project does not match SUPABASE_URL.');
}else if(!local)throw Error('Hosted execution requires --project-ref for the development project. This creates two QA users and a saved fixture.');
if(process.env.VITE_SUPABASE_URL!==url)throw Error('Browser and server Supabase URLs must match.');
const httpOrigin=process.env.VERIFY_HTTP_ORIGIN;
if(httpOrigin){
 const target=new URL(httpOrigin);
 if(!['localhost','127.0.0.1'].includes(target.hostname)||target.protocol!=='http:'||target.origin!==httpOrigin)throw Error('VERIFY_HTTP_ORIGIN must be an exact local HTTP origin.');
 if(!process.env.STRIPE_SECRET_KEY?.startsWith('sk_test_'))throw Error('HTTP billing verification requires a Stripe sandbox key.');
}
const invoke=async(handler,request)=>httpOrigin?fetch(request):handler(request);
const options={auth:{persistSession:false,autoRefreshToken:false}},admin=createClient(url,key,options);
const check=r=>{if(r.error)throw r.error;return r.data;},must=(ok,message)=>{if(!ok)throw Error(message);};
const run=randomUUID().slice(0,8),identities=[];
for(const name of ['alice','bob']){
 const password=randomBytes(24).toString('base64url'),email=`pathworthy-${name}-${run}@example.test`;
 const created=check(await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{purpose:'development-integration-verification'}}));
 const client=createClient(url,pub,options),signed=check(await client.auth.signInWithPassword({email,password}));
 identities.push({id:created.user.id,client,token:signed.session.access_token,refresh:signed.session.refresh_token,email});
}
const [alice,bob]=identities;
execFileSync(process.execPath,['scripts/import_saved_audit.mjs','--account-id',alice.id,'--dir','examples/distropixel','--access','preview'],{stdio:['ignore','pipe','pipe'],env:process.env});
const audit=check(await alice.client.from('audits').select('id,status,suggestion_count').single());
must(audit.status==='complete'&&audit.suggestion_count===7,'Saved audit metadata was not imported');
must(check(await alice.client.from('audit_suggestions').select('id')).length===3,'Free RLS limit failed');
must(check(await bob.client.from('audits').select('id')).length===0,'Cross-account audit isolation failed');
must(check(await bob.client.from('audit_suggestions').select('id')).length===0,'Cross-account suggestion isolation failed');
must(check(await alice.client.from('audit_artifacts').select('id')).length===0,'Free account can list paid artifacts');
const file=check(await admin.from('audit_artifacts').select('*').eq('audit_id',audit.id).eq('kind','csv').single());
must(Boolean((await alice.client.storage.from('audit-outputs').download(file.object_path)).error),'Direct private Storage access unexpectedly succeeded');
process.env.APP_ORIGIN=httpOrigin||'http://localhost:8888';
const request=token=>new Request(`${process.env.APP_ORIGIN}/api/download`,{method:'POST',headers:{Origin:process.env.APP_ORIGIN,Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({artifactId:file.id})});
must((await invoke(download,request(alice.token))).status===404,'Free download gate failed');
let checkoutVerified=false;
if(httpOrigin){
 const post=async(path,payload)=>fetch(`${httpOrigin}${path}`,{method:'POST',headers:{Origin:httpOrigin,Authorization:`Bearer ${alice.token}`,'Content-Type':'application/json'},body:JSON.stringify(payload)});
 const opened=await post('/api/checkout',{plan:'audit',auditId:audit.id});
 must(opened.status===200,'HTTP test Checkout could not be opened');
 const {url:checkoutUrl}=await opened.json(),billing=new Stripe(process.env.STRIPE_SECRET_KEY);
 const checkoutId=new URL(checkoutUrl).pathname.split('/').pop();
 try{
  const checkout=await billing.checkout.sessions.retrieve(checkoutId);
  must(!checkout.livemode&&checkout.status==='open'&&checkout.payment_status==='unpaid'&&checkout.amount_total===3900&&checkout.currency==='usd'&&checkout.metadata.account_id===alice.id&&checkout.metadata.unlock_audit_id===audit.id,'Test Checkout does not match the owned $39 unlock');
  must(check(await alice.client.from('audit_suggestions').select('id')).length===3,'An unpaid Checkout unlocked results');
  const portal=await post('/api/billing-portal',{});
  must(portal.status===200&&new URL((await portal.json()).url).hostname==='billing.stripe.com','HTTP billing portal did not open');
  checkoutVerified=true;
 }finally{await billing.checkout.sessions.expire(checkoutId);}
}
// Synthetic development database fulfillment only; this does not verify Stripe Checkout.
check(await admin.rpc('grant_payment',{p_event:`local:${run}`,p_type:'local.fixture',p_account:alice.id,p_source:`local:${run}`,p_kind:'audit',p_subscription:null,p_start:new Date().toISOString(),p_end:null,p_unlock:audit.id}));
must(check(await alice.client.from('audit_suggestions').select('id')).length===7,'Paid RLS unlock failed');
must((await invoke(download,request(bob.token))).status===404,'Cross-account download gate failed');
const response=await invoke(download,request(alice.token));must(response.status===200,'Paid download failed');
const signed=await response.json();must(signed.expiresIn===60,'Download endpoint TTL differs from policy');
must((await fetch(signed.url)).status===200,'Signed output could not be retrieved');
const short=check(await admin.storage.from('audit-outputs').createSignedUrl(file.object_path,1));
await new Promise(r=>setTimeout(r,2200));
must((await fetch(short.signedUrl,{cache:'no-store'})).status!==200,'Expired Storage URL was accepted');
check(await alice.client.auth.signOut());
must(Boolean((await alice.client.auth.refreshSession({refresh_token:alice.refresh})).error),'Signed-out refresh token was accepted');
must((await invoke(download,request('invalid.jwt.token'))).status===401,'Invalid bearer token was accepted');
await mkdir('.local',{recursive:true});
await writeFile('.local/accounts-verification.json',JSON.stringify({run,project:project||'local',httpOrigin:httpOrigin||null,completedAt:new Date().toISOString(),auditId:audit.id,accounts:identities.map(({id,email})=>({id,email})),checks:['real auth login','free preview RLS','cross-account RLS','private Storage denial','synthetic development paid unlock','paid signed download','expired download denial','logout refresh revocation','invalid token denial'],stripeIntegration:checkoutVerified?'unpaid sandbox Checkout and portal HTTP verified; Checkout expired, no charge; fulfillment not exercised':'not exercised'},null,2));
console.log('Supabase Auth, RLS and private Storage verification passed. No passwords, tokens or signed URLs printed.');
