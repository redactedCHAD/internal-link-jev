import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
let db;
const rows=async(sql,args=[])=> (await db.query(sql,args)).rows;
before(async()=>{
 db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);`);
 await db.exec((await readFile('supabase/migrations/202612100001_accounts.sql','utf8')).replace('create extension if not exists pgcrypto;',''));
 await db.exec(await readFile('supabase/migrations/202612110001_worker.sql','utf8'));
 await db.exec(await readFile('supabase/migrations/202612120001_preview_five.sql','utf8'));
});
after(()=>db.close());
async function queue(){const id=randomUUID();await db.query('insert into auth.users values($1)',[id]);const audit=(await rows('select reserve_audit($1,$2,100,$3) id',[id,'https://distropixel.com',randomUUID()]))[0].id;return {id,audit};}
test('lease fencing, quota reconciliation and atomic results publication',async()=>{
 const {id,audit}=await queue();const job=(await rows('select * from claim_audit()'))[0];assert.equal(job.id,audit);
 assert.equal((await rows('select * from claim_audit()')).length,0);
 assert.equal((await rows('select heartbeat_audit($1,$2) ok',[audit,randomUUID()]))[0].ok,false);
 const files=['csv','xlsx','html'].map(kind=>({kind,object_path:`${id}/${audit}/${job.lease_token}/${kind}`,filename:`out.${kind}`,bytes:10}));
 const args=[audit,job.lease_token,20,1,JSON.stringify([{source:'https://distropixel.com/',target:'https://distropixel.com/about/',anchor:'about',text:'read about us'}]),JSON.stringify(files),'{}'];
 assert.equal((await rows('select complete_audit($1,$2,$3,$4,$5,$6,$7) ok',args))[0].ok,true);
 assert.equal((await rows('select pages_reserved from allowances where account_id=$1',[id]))[0].pages_reserved,20);
 assert.equal((await rows('select complete_audit($1,$2,$3,$4,$5,$6,$7) ok',args))[0].ok,false);
 assert.equal((await rows('select fail_audit($1,$2,$3) ok',[audit,job.lease_token,'late failure']))[0].ok,false);
 assert.equal((await rows('select count(*)::int n from audit_suggestions where audit_id=$1',[audit]))[0].n,1);
});
test('expired leases reject completion and recovery refunds only once',async()=>{
 const {id,audit}=await queue();const job=(await rows('select * from claim_audit()'))[0];
 await db.query("update audits set lease_until=now()-interval '1 second' where id=$1",[audit]);
 const retry=(await rows('select * from claim_audit()'))[0];assert.notEqual(retry.lease_token,job.lease_token);
 assert.equal((await rows('select fail_audit($1,$2,$3) ok',[audit,job.lease_token,'stale']))[0].ok,false);
 await db.query("update audits set lease_until=now()-interval '1 second',attempts=3 where id=$1",[audit]);
 await rows('select * from claim_audit()');await rows('select * from claim_audit()');
 const allowance=(await rows('select audits_used,pages_reserved from allowances where account_id=$1',[id]))[0];
 assert.deepEqual(allowance,{audits_used:0,pages_reserved:0});
 assert.equal((await rows('select status from audits where id=$1',[audit]))[0].status,'failed');
});
test('browser roles cannot claim jobs or restore their own credits',async()=>{
 await db.exec('set role authenticated');
 try{
  await assert.rejects(()=>rows('select * from claim_audit()'),/permission denied/);
  await assert.rejects(()=>rows('select fail_audit($1,$2,$3)',[randomUUID(),randomUUID(),'refund']),/permission denied/);
 }finally{await db.exec('reset role');}
});
