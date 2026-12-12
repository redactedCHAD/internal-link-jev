import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
let db;
before(async()=>{
 db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);`);
 const sql=(await readFile('supabase/migrations/202612100001_accounts.sql','utf8')).replace('create extension if not exists pgcrypto;','');
 await db.exec(sql);
 await db.exec(await readFile('supabase/migrations/202612110001_worker.sql','utf8'));
 await db.exec(await readFile('supabase/migrations/202612120001_preview_five.sql','utf8'));
});
after(()=>db.close());
const rows=async(sql,params=[])=> (await db.query(sql,params)).rows;
async function user(){const id=randomUUID();await db.query('insert into auth.users values($1)',[id]);return id;}
async function reserve(id,pages=100,key=randomUUID()){return (await rows('select public.reserve_audit($1,$2,$3,$4) id',[id,'https://distropixel.com',pages,key]))[0].id;}
async function asUser(id,fn){await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);try{return await fn();}finally{await db.exec('reset role');}}
async function payment(id,{event=randomUUID(),source=randomUUID(),kind='audit',unlock=null}={}){
 return rows('select public.grant_payment($1,$2,$3,$4,$5,$6,$7,$8,$9) granted',[event,'checkout.session.completed',id,source,kind,null,new Date().toISOString(),null,unlock]);
}
test('account provision grants one free audit; reservation retries do not spend twice',async()=>{
 const id=await user(),key=randomUUID(),audit=await reserve(id,100,key);
 assert.equal(await reserve(id,100,key),audit);
 await assert.rejects(()=>reserve(id),/No allowance/);
 assert.equal((await rows('select audits_used from public.allowances where account_id=$1',[id]))[0].audits_used,1);
});
test('free preview filtering and account isolation happen inside PostgreSQL',async()=>{
 const alice=await user(),bob=await user(),audit=await reserve(alice);
 for(let rank=1;rank<=6;rank++)await db.query('insert into public.audit_suggestions(audit_id,rank,source_url,target_url,anchor,paragraph) values($1,$2,$3,$4,$5,$6)',[audit,rank,'https://source.example','https://target.example','anchor','paragraph']);
 await db.query("update public.audits set status='complete' where id=$1",[audit]);
 await db.query("insert into public.audit_artifacts(audit_id,kind,object_path,filename,bytes) values($1,'csv',$2,'links.csv',12)",[audit,`${alice}/${audit}/links.csv`]);
 await asUser(alice,async()=>{assert.equal((await rows('select * from public.audit_suggestions')).length,5);assert.equal((await rows('select * from public.audit_artifacts')).length,0);await assert.rejects(()=>db.exec("update public.audits set full_access=true"));});
 await asUser(bob,async()=>{assert.equal((await rows('select * from public.audits')).length,0);assert.equal((await rows('select * from public.audit_suggestions')).length,0);});
 await payment(alice,{unlock:audit});
 await asUser(alice,async()=>{assert.equal((await rows('select * from public.audit_suggestions')).length,6);assert.equal((await rows('select * from public.audit_artifacts')).length,1);});
});
test('different Stripe events for the same payment cannot grant duplicate credits',async()=>{
 const id=await user(),source=`checkout:${randomUUID()}`,event=randomUUID();
 await payment(id,{source,event});await payment(id,{source,event});await payment(id,{source});
 assert.equal((await rows("select * from public.allowances where account_id=$1 and kind='audit'",[id])).length,1);
});
test('paid credits are preferred; a 500-page audit consumes a one-off allowance',async()=>{
 const id=await user();await payment(id);const audit=await reserve(id,500);
 assert.equal((await rows('select full_access from public.audits where id=$1',[audit]))[0].full_access,true);
 await assert.rejects(()=>reserve(id,101),/No allowance/);
 assert.equal((await rows("select audits_used from public.allowances where account_id=$1 and kind='free'",[id]))[0].audits_used,0);
});
test('a billing event cannot unlock another account and failed fulfillment is retryable',async()=>{
 const alice=await user(),bob=await user(),audit=await reserve(bob),event=randomUUID();
 await db.query("update public.audits set status='complete' where id=$1",[audit]);
 await assert.rejects(()=>payment(alice,{event,unlock:audit}),/not eligible/);
 assert.equal((await rows('select * from public.stripe_events where event_id=$1',[event])).length,0);
});
test('a second distinct purchase for an already unlocked report yields a scan credit',async()=>{
 const id=await user(),audit=await reserve(id);await db.query("update public.audits set status='complete' where id=$1",[audit]);
 await payment(id,{unlock:audit});await payment(id,{unlock:audit});
 assert.equal((await rows("select * from public.allowances where account_id=$1 and kind='audit'",[id])).length,1);
});
test('browser roles cannot call privileged billing or quota functions',async()=>{
 const id=await user();await asUser(id,async()=>{await assert.rejects(()=>reserve(id),/permission denied/);await assert.rejects(()=>rows('select * from public.billing_customers'),/permission denied/);});
 assert.equal((await rows("select public from storage.buckets where id='audit-outputs'"))[0].public,false);
});
test('monthly grants enforce both aggregate page and audit limits without renewal duplication',async()=>{
 const id=await user(),subscription='sub_scaffold',source='period:'+randomUUID();
 const grant=()=>rows("select public.grant_payment($1,'invoice.paid',$2,$3,'solo',$4,now()-interval '1 minute',now()+interval '30 days',null)",[randomUUID(),id,source,subscription]);
 await grant();await grant();
 assert.equal((await rows("select count(*)::int n from public.allowances where account_id=$1 and kind='solo'",[id]))[0].n,1);
 await reserve(id,400);await reserve(id,400);
 // This exceeds the remaining monthly pages AND the free allowance.
 await assert.rejects(()=>reserve(id,201),/No allowance/);
 await reserve(id,200);
 await assert.rejects(()=>reserve(id,101),/No allowance/);
});
test('expired subscription allowances cannot fund a new job',async()=>{
 const id=await user();await reserve(id); // consume the free preview first
 await rows("select public.grant_payment($1,'invoice.paid',$2,$3,'solo','sub_expired',now()-interval '60 days',now()-interval '30 days',null)",[randomUUID(),id,randomUUID()]);
 await assert.rejects(()=>reserve(id,500),/No allowance/);
});
