/** Admin-only bridge from an existing local audit to a private account library.
 * Does not crawl, invoke models, create customers, or charge cards.
 * Example: node --env-file=.env scripts/import_saved_audit.mjs --account-id UUID
 *   --dir examples/distropixel --access preview
 */
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createClient} from '@supabase/supabase-js';
import {requireUuid} from '../server/policy.js';
const args=process.argv.slice(2),value=name=>args[args.indexOf(name)+1];
for(const name of ['--account-id','--dir','--access'])if(!args.includes(name))throw Error(`${name} is required`);
const account=requireUuid(value('--account-id')),folder=resolve(value('--dir')),access=value('--access');
if(!['preview','full'].includes(access))throw Error('Choose preview or full explicitly');
if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Supabase server credentials are required');
const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const check=r=>{if(r.error)throw r.error;return r.data;};
const links=JSON.parse(await readFile(resolve(folder,'data/links.json'),'utf8'));
const pages=JSON.parse(await readFile(resolve(folder,'data/pages.json'),'utf8'));
const judgments=JSON.parse(await readFile(resolve(folder,'data/judgements.json'),'utf8'));
check(await db.from('accounts').select('id').eq('id',account).single());
const audit=check(await db.from('audits').insert({account_id:account,site_url:pages[0].url,page_limit:pages.length,full_access:access==='full',status:'running',request_key:crypto.randomUUID()}).select('id').single());
try{
 if(links.length)check(await db.from('audit_suggestions').insert(links.map((l,i)=>({audit_id:audit.id,rank:i+1,source_url:l.source,target_url:l.target,anchor:l.anchor,paragraph:l.text,scores:{confidence:l.confidence,link_warranted:l.link_warranted,anchor_available:l.anchor_available}}))));
 for(const [kind,name] of [['csv','internal-links.csv'],['xlsx','jev-decisions.xlsx'],['html','jev-dashboard.html']]){
  const data=await readFile(resolve(folder,'out',name)),objectPath=`${account}/${audit.id}/${name}`;
  check(await db.storage.from('audit-outputs').upload(objectPath,data,{contentType:'application/octet-stream',upsert:false}));
  check(await db.from('audit_artifacts').insert({audit_id:audit.id,kind,object_path:objectPath,filename:name,bytes:data.byteLength}));
 }
 check(await db.from('audits').update({status:'complete',page_count:pages.length,decision_count:judgments.length,suggestion_count:links.length,completed_at:new Date().toISOString()}).eq('id',audit.id));
 console.log(`Imported private audit ${audit.id} as ${access}. No model calls or billing performed.`);
}catch(e){await db.from('audits').update({status:'failed',error_message:'Import incomplete; administrator action required'}).eq('id',audit.id);throw e;}
