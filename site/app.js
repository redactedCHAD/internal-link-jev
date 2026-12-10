const $ = id => document.getElementById(id);
let version = 'v1', example = 0;
const reports = {v1:'examples/ace-north-metro-denver/out/jev-dashboard.html',v2:'examples/ace-north-metro-denver-v2/out/jev-dashboard.html'};
function showExample(){
  const data = window.AUDIT_EXAMPLES?.[version];
  if (!data?.length) return;
  const r=data[example % data.length];
  $('sourceTitle').textContent=r.source_title;
  $('sourcePath').textContent=new URL(r.source).pathname;
  const quote=$('exampleText');quote.replaceChildren();
  const start=r.text.indexOf(r.anchor);
  if(start>=0 && r.anchor){quote.append(document.createTextNode(r.text.slice(0,start)));const mark=document.createElement('mark');mark.textContent=r.anchor;quote.append(mark,document.createTextNode(r.text.slice(start+r.anchor.length)));}else quote.textContent=r.text;
  $('targetTitle').textContent=r.target_title;
  $('targetPath').textContent=new URL(r.target).pathname;
  $('fitResult').textContent=version==='v2'?`Area: ${r.geographic_fit?.choice || 'not scored'} / Service fit: ${r.service_fit?.toFixed(2) ?? 'not scored'}`:'Every anchor needs your review';
}
function selectVersion(v){version=v;example=0;$('modeV1').setAttribute('aria-pressed',v==='v1');$('modeV2').setAttribute('aria-pressed',v==='v2');$('versionLabel').textContent=v==='v1'?'Original plan':'Fit screening';$('linkCount').replaceChildren(document.createTextNode(v==='v1'?'61':'29'));const label=document.createElement('span');label.textContent='suggested links';$('linkCount').append(label);$('versionDescription').textContent=v==='v1'?'A broad review queue. You check the wording and destination before implementation.':'A stricter queue using geographic and service evidence. Uncertain coverage is held for review.';$('openReport').href=reports[v];showExample();}
$('modeV1').onclick=()=>selectVersion('v1');$('modeV2').onclick=()=>selectVersion('v2');$('nextExample').onclick=()=>{example++;showExample();};showExample();
let returnFocus;
function openDialog(id,trigger){returnFocus=trigger;$(id).showModal();}
document.querySelectorAll('[data-setup]').forEach(button=>button.onclick=()=>openDialog('setupDialog',button));
$('openGuide').onclick=e=>openDialog('guideDialog',e.currentTarget);
for(const id of ['setupDialog','guideDialog']){$(id).addEventListener('close',()=>returnFocus?.focus());$(id).addEventListener('click',e=>{if(e.target===$(id)){const r=$(id).getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$(id).close();}});}
function command(){
  const value=$('siteUrl').value.trim();$('copyStatus').textContent='';
  if(!value){$('urlError').textContent='';$('auditCommand').textContent='Add your website to prepare the command.';return null;}
  try{const u=new URL(/^[a-z]+:\/\//i.test(value)?value:'https://'+value);if(!['http:','https:'].includes(u.protocol)||!u.hostname.includes('.')||u.username||u.password)throw Error();u.hash='';u.search='';const directory=$('agent').value==='claude'?'.claude':'.codex';const text=`python ~/${directory}/skills/jev-internal-links/scripts/run.py '${u.href.replace(/'/g,'%27')}' --max-cost 3 --no-open`;$('urlError').textContent='';$('auditCommand').textContent=text;return text;}catch{$('urlError').textContent='Enter a website such as https://example.com.';$('auditCommand').textContent='A valid website is needed.';return null;}
}
$('siteUrl').addEventListener('input',command);$('agent').addEventListener('change',command);
$('copyCommand').onclick=async()=>{const text=command();if(!text){$('siteUrl').focus();return;}try{await navigator.clipboard.writeText(text);$('copyStatus').textContent='Command copied. Run it after completing setup.';}catch{$('copyStatus').textContent='Select and copy the command above; clipboard access is unavailable.';}};
