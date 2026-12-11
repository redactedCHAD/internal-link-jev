/** Official CLI listener; secrets stay in environment/.env and are redacted from output. */
import {execFileSync,spawn} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const key=process.env.STRIPE_SECRET_KEY;
if(!key?.startsWith('sk_test_'))throw Error('A sandbox key is required.');
const binary=process.env.STRIPE_CLI||resolve('.local/stripe/stripe.exe');
const env={...process.env,STRIPE_API_KEY:key};
const secret=execFileSync(binary,['listen','--print-secret','--skip-update'],{env,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
if(!/^whsec_[a-zA-Z0-9]+$/.test(secret))throw Error('Unexpected signing-secret response.');
let text=await readFile('.env','utf8');
text=/^STRIPE_WEBHOOK_SECRET=.*$/m.test(text)?text.replace(/^STRIPE_WEBHOOK_SECRET=.*$/m,`STRIPE_WEBHOOK_SECRET=${secret}`):text+`\nSTRIPE_WEBHOOK_SECRET=${secret}\n`;
await writeFile('.env',text,{mode:0o600});
console.log('Local Stripe signing secret saved. Restart Netlify Dev after first setup.');
const child=spawn(binary,['listen','--events','checkout.session.completed,checkout.session.async_payment_succeeded,invoice.paid','--forward-to','http://localhost:8888/api/stripe-webhook','--skip-update'],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});
const redact=data=>process.stdout.write(data.toString().replace(/whsec_[a-zA-Z0-9]+/g,'[signing secret saved locally]'));
child.stdout.on('data',redact);child.stderr.on('data',redact);
process.on('SIGINT',()=>child.kill());process.on('SIGTERM',()=>child.kill());
child.on('exit',code=>process.exitCode=code||0);
