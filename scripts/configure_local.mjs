/** Populate only local Supabase settings; never print keys or overwrite Stripe settings. */
import {execFileSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const binary=process.execPath;
const cli=resolve('node_modules/supabase/dist/supabase.js');
const status=JSON.parse(execFileSync(binary,[cli,'status','--output','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
const api=status.API_URL,publicKey=status.PUBLISHABLE_KEY||status.ANON_KEY,secret=status.SERVICE_ROLE_KEY||status.SECRET_KEY;
if(!api||!publicKey||!secret||!['127.0.0.1','localhost'].includes(new URL(api).hostname))throw Error('Expected a running LOCAL Supabase project with complete credentials');
let text;try{text=await readFile('.env','utf8');}catch{text=await readFile('.env.example','utf8');}
const values={VITE_SUPABASE_URL:api,VITE_SUPABASE_PUBLISHABLE_KEY:publicKey,SUPABASE_URL:api,SUPABASE_SERVICE_ROLE_KEY:secret,APP_ORIGIN:'http://localhost:8888'};
for(const [key,value] of Object.entries(values)){const line=`${key}=${value}`;const pattern=new RegExp(`^${key}=.*$`,'m');text=pattern.test(text)?text.replace(pattern,line):text+'\n'+line;}
await writeFile('.env',text,{mode:0o600});
console.log('Local Supabase configuration saved to ignored .env. Stripe settings preserved. No keys printed.');
