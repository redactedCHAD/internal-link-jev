/** Single-job-at-a-time worker. Run on a separate host, never in a Netlify request. */
import {createClient} from '@supabase/supabase-js';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const dataRoot=resolve(process.env.WORKER_DATA_DIR||join(root,'.local','worker'));
const scripts=join(root,'skills','jev-internal-links','scripts');
const python=process.env.WORKER_PYTHON||'python3';
const maxCost=Number(process.env.WORKER_MAX_COST_USD||'1');
if(!Number.isFinite(maxCost)||maxCost<=0||maxCost>3)throw Error('Set a worker cost cap above 0 and at most $3 per job.');
if(process.env.WORKER_ENABLED!=='true')throw Error('Set WORKER_ENABLED=true only on the dedicated worker host.');
if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Supabase server credentials are required.');
const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const check=r=>{if(r.error)throw r.error;return r.data;};
const rpc=async(name,args={})=>check(await db.rpc(name,args));
const once=process.argv.includes('--once');
let stopping=false;
process.on('SIGINT',()=>{stopping=true;});process.on('SIGTERM',()=>{stopping=true;});
async function json(path){return JSON.parse(await readFile(path,'utf8'));}
async function run(command,args,env,signal,timeout=720000){
 return new Promise((accept,reject)=>{
  const child=spawn(command,args,{cwd:root,env,signal,windowsHide:true,stdio:['ignore','pipe','pipe']});
  // Raw model text and provider failures stay in the isolated local job log.
  let output='';const collect=b=>{output=(output+b.toString()).slice(-64000);};
  child.stdout.on('data',collect);child.stderr.on('data',collect);
  const timer=setTimeout(()=>child.kill(),timeout);
  child.once('error',e=>{clearTimeout(timer);reject(e);});
  child.once('exit',code=>{clearTimeout(timer);code===0?accept(output):reject(Error(`Stage exited ${code}`));});
 });
}
async function job(work){
 if(!/^[a-f0-9-]{36}$/.test(work.id)||!/^[a-f0-9-]{36}$/.test(work.lease_token))throw Error('Invalid job identifier');
 const dir=join(dataRoot,work.id);await mkdir(dir,{recursive:true});
 const env={...Object.fromEntries(Object.entries(process.env).filter(([key])=>! /^(STRIPE_|SUPABASE_|VITE_|RESEND_|SMTP_)/.test(key))),JEV_WORKDIR:dir,PYTHONIOENCODING:'utf-8',PYTHONUTF8:'1',TOKENIZERS_PARALLELISM:'false'};
 // Per-audit data/cache survives lease retries, never shared across accounts.
 await copyFile(join(root,'skills','jev-internal-links','config.template.yaml'),join(dir,'config.yaml'));
 const abort=new AbortController();let leaseLost=false,heartbeatBusy=false;
 const beat=async()=>{
  if(heartbeatBusy)return;heartbeatBusy=true;
  try{if(!await rpc('heartbeat_audit',{p_audit:work.id,p_lease:work.lease_token}))throw Error('Lease lost');}
  catch{leaseLost=true;abort.abort();}finally{heartbeatBusy=false;}
 };
 const timer=setInterval(beat,20000);
 let stage='crawl';
 const step=async(name,args=[])=>{
  if(leaseLost||stopping)throw Error('Worker stopped or lease lost');
  const output=await run(python,[join(scripts,name),...args],env,abort.signal);
  await writeFile(join(dir,`${name}.log`),output);
 };
 try{
  const output=await run(python,[join(root,'worker','safe_crawl.py'),'--url',work.site_url,'--dir',dir,'--pages',String(work.page_limit)],env,abort.signal);
  await writeFile(join(dir,'crawl.log'),output);
  const pages=await json(join(dir,'data','pages.json'));
  const hasPassages=pages.some(p=>p.passages?.length);
  let decisions=[];
  if(hasPassages&&pages.length>1){
   stage='shortlist';await step('shortlist.py');
   const candidates=await json(join(dir,'data','candidates.json'));
   if(candidates.length*0.0005>maxCost)throw Error('Model reservation exceeds this job’s spend cap');
   if(candidates.length){
    stage='judge';await step('score.py');
    decisions=await json(join(dir,'data','judgements.json'));
    if(decisions.length!==candidates.length||decisions.some(d=>d.response?.error||!d.response?.answers))throw Error('Incomplete model decisions');
   }
  }
  // A real crawl with no eligible passages is a valid zero-suggestion audit.
  if(!decisions.length)await writeFile(join(dir,'data','judgements.json'),'[]');
  stage='reports';
  await step('allocate.py');await step('anchors.py');await step('report.py');await step('decisions.py');
  const links=await json(join(dir,'data','links.json'));
  const pageUrls=new Set(pages.map(p=>p.url));
  const suggestions=links.map(l=>{
   if(!pageUrls.has(l.source)||!pageUrls.has(l.target)||!l.anchor||!l.text.includes(l.anchor))throw Error('Suggestion evidence is invalid');
   return {source:l.source,target:l.target,anchor:l.anchor,text:l.text,scores:{confidence:l.confidence,link_warranted:l.link_warranted,anchor_available:l.anchor_available}};
  });
  stage='storage';const artifacts=[];
  for(const [kind,name]of [['csv','internal-links.csv'],['xlsx','jev-decisions.xlsx'],['html','jev-dashboard.html']]){
   await beat();if(leaseLost)throw Error('Lease lost');
   const bytes=await readFile(join(dir,'out',name));
   if(bytes.length>50*1024*1024)throw Error('Artifact exceeds storage limit');
   const path=`${work.account_id}/${work.id}/${work.lease_token}/${name}`;
   check(await db.storage.from('audit-outputs').upload(path,bytes,{contentType:'application/octet-stream',upsert:false}));
   artifacts.push({kind,object_path:path,filename:name,bytes:bytes.length});
  }
  stage='complete';
  if(!await rpc('complete_audit',{p_audit:work.id,p_lease:work.lease_token,p_pages:pages.length,p_decisions:decisions.length,p_suggestions:suggestions,p_artifacts:artifacts,p_summary:await json(join(dir,'data','crawl-status.json'))}))throw Error('Completion lease rejected');
  console.log(JSON.stringify({audit:work.id,status:'complete',pages:pages.length,suggestions:suggestions.length}));
 }catch(e){
  // Preserve details locally, expose only a bounded stage label to the customer.
  await writeFile(join(dir,'worker-error.log'),`${stage}: ${e.message}`);
  if(!leaseLost){await rpc('fail_audit',{p_audit:work.id,p_lease:work.lease_token,p_message:`The ${stage} stage could not complete. Your scan credit was restored.`});}
  console.error(JSON.stringify({audit:work.id,status:'failed',stage,leaseLost}));
 }finally{clearInterval(timer);}
}
await mkdir(dataRoot,{recursive:true});
do{
 const rows=await rpc('claim_audit');
 if(rows.length)await job(rows[0]);
 else if(!once&&!stopping)await new Promise(r=>setTimeout(r,5000));
}while(!once&&!stopping);
