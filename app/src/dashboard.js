import {markdownReport, slug} from './report-data.js';
import reportFont from '../../site/dm-sans-report.ttf?url';
import './dashboard.css';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function url(value) { try { const u = new URL(value); return u.protocol === 'https:' ? u.href : '#'; } catch { return '#'; } }
function passage(r) {
  const index = r.paragraph.indexOf(r.anchor);
  return index < 0 ? esc(r.paragraph) : esc(r.paragraph.slice(0,index)) + '<mark>' + esc(r.anchor) + '</mark>' + esc(r.paragraph.slice(index+r.anchor.length));
}
const download = (data, type, filename) => {
  const href = URL.createObjectURL(new Blob([data], {type}));
  const a = document.createElement('a'); a.href = href; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
};
let fontPromise;
async function fontData() {
  fontPromise ||= fetch(reportFont).then(r => {if(!r.ok)throw Error('Report font could not load. Please retry.');return r.arrayBuffer();}).then(buffer => {
    let binary = ''; for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte);
    return btoa(binary);
  });
  try {return await fontPromise;} catch(e){fontPromise=null;throw e;}
}
export function mountDashboard(root, report, {onUnlock, onBack, files = [], onDownload} = {}) {
  const hidden = Math.max(0, report.total - report.suggestions.length);
  root.innerHTML = `<section class="report-dashboard">
    <div class="report-eyebrow"><span>${report.sample ? 'SAVED SAMPLE / DISTROPIXEL' : 'YOUR SAVED AUDIT'}</span><span>${esc(report.date)} / ${report.preview?'FREE PREVIEW':'FULL REPORT'}</span></div>
    <div class="report-heading"><div><h1>Every connection.<br><em>A reason to exist.</em></h1><p>${esc(report.site)} <span class="report-dot">●</span> ${report.pages} pages reviewed${report.decisions===null?'':` / ${report.decisions} paragraph decisions`}</p></div><div class="report-actions"><button class="primary" data-export="pdf">↓ PDF findings</button><button class="secondary" data-export="md">↓ Agent handoff .md</button><button class="secondary" data-guide>How to read this</button>${onBack?'<button class="secondary" data-back>Back to library</button>':''}</div></div>
    <p class="export-caption">${report.preview?`Exports include the ${report.suggestions.length} visible suggestions. Full exports are available with an unlocked audit.`:'Export the complete findings as a styled PDF or a developer implementation brief.'}</p><p role="status" class="report-status" aria-live="polite"></p>
    ${report.sample?'<div class="sample-note"><strong>A real audit. A saved example.</strong><span>DistroPixel / December 10, 2026. Explore the same dashboard used for your scans. This does not start an audit or consume a credit.</span></div>':''}
    <div class="report-metrics"><div><span>Coverage</span><strong>${report.pages}<small>pages reviewed</small></strong></div><div><span>Opportunity</span><strong>${report.total}<small>proposed connections</small></strong></div><div><span>Your view</span><strong>${report.suggestions.length}<small>${report.preview?'suggestions to explore':'suggestions unlocked'}</small></strong></div><div class="metric-accent"><span>Final say</span><strong>You.<small>review before publishing</small></strong></div></div>
    <div class="report-workspace"><div class="report-main"><div class="report-toolbar"><div class="report-tabs" role="tablist" aria-label="Report view"><button role="tab" aria-selected="true" data-tab="suggestions">Suggestions <span>${report.total}</span></button><button role="tab" aria-selected="false" data-tab="destinations">Destinations</button></div><label class="report-search">Search visible suggestions<input type="search" placeholder="Search copy or URLs" data-search></label></div><div data-results></div></div>
    <aside class="report-aside"><span class="report-kicker">THE WAY FORWARD</span><h2>Useful over<br>automatic.</h2><p>Every suggestion starts with your existing copy. Check the promise of the anchor against the page it leads to.</p><ol><li>Read the paragraph.</li><li>Inspect the destination.</li><li>Approve the wording.</li><li>Hand off the change.</li></ol><hr><h3>Ready to share?</h3><p>PDF findings for a stakeholder. A Markdown brief with exact source copy, URLs, anchors and acceptance checks for your agent or developer.</p><hr><p class="small">Confidence is a model estimate. No links are published by this dashboard.</p>${files.length?'<div class="saved-exports"><h3>Saved audit files</h3>'+files.map(f=>`<button class="secondary" data-file="${esc(f.id)}">Download ${esc(f.kind.toUpperCase())}</button>`).join('')+'</div>':''}</aside></div>
    <dialog class="report-guide"><form method="dialog"><button class="secondary">Close tutorial</button></form><span class="report-kicker">READING THE REPORT</span><h2>A proposal you can inspect.</h2><p>Pathworthy finds related destinations, asks Jev whether a link is useful, applies page caps and confidence rules, then selects words already present in the paragraph.</p><p>The highlighted phrase is the suggested anchor. The source URL identifies where to edit; the destination URL identifies where the link would lead. Check both pages before implementing.</p><p>Review choices stay in this browser. They do not update your website. PDF and Markdown buttons export all suggestions visible under your access level, including ones marked for revision; review choices are recorded in the export.</p><p>${report.preview?`${hidden} additional suggestions are locked. Blurred rows are illustrative placeholders; their actual URLs and copy are not loaded.`:'This unlocked view includes every saved suggestion.'}</p></dialog>
  </section>`;
  const view = root.querySelector('[data-results]'), search = root.querySelector('[data-search]');
  const storageKey = 'pathworthy-review:' + report.site + ':' + report.date;
  let decisions = {}; try {decisions=JSON.parse(localStorage.getItem(storageKey)||'{}');} catch {}
  let tab = 'suggestions';
  const lock = hidden ? `<section class="locked-section"><div class="locked-content" aria-hidden="true" inert>${Array.from({length:Math.min(3,hidden)},(_,i)=>`<div class="locked-placeholder"><span>SUGGESTION ${report.suggestions.length+i+1}</span><h3>An additional connection to review</h3><div></div><div></div><div></div></div>`).join('')}</div><div class="unlock-panel"><span class="lock-symbol" aria-hidden="true">◈</span><h2>${hidden} more connections.<br>Your next useful click.</h2><p>Unlock the remaining URLs, source copy and complete exports.</p><button class="primary" data-unlock>${report.sample?'Try your own website':onUnlock?'Unlock this audit / $39':'Paid unlock coming soon'}</button><span class="small">${report.sample?'Your sample downloads include the first five suggestions.':'Your existing preview remains saved in your account.'}</span></div></section>` : '';
  const render = () => {
    const q=search.value.toLowerCase(), rows=report.suggestions.filter(r=>[r.source,r.target,r.anchor,r.paragraph].some(v=>v.toLowerCase().includes(q)));
    const cards = rows.map(r=>`<article class="suggestion-card"><div class="suggestion-top"><span>SUGGESTION ${String(r.rank).padStart(2,'0')}</span><span>${r.confidence===null?'REVIEW REQUIRED':`${Math.round(r.confidence*100)}% MODEL CONFIDENCE`}</span></div><div class="suggestion-copy"><span class="report-kicker">EXISTING SOURCE COPY</span><p>${passage(r)}</p><a class="source-url" href="${esc(url(r.source))}" target="_blank" rel="noopener noreferrer">${esc(r.source)} ↗</a></div><div class="destination-row"><span class="destination-icon" aria-hidden="true">↳</span><div><span class="report-kicker">SUGGESTED DESTINATION</span><a href="${esc(url(r.target))}" target="_blank" rel="noopener noreferrer">${esc(r.target)} ↗</a></div></div><div class="review-actions"><span>Your editorial call</span><button data-review="approve" data-rank="${r.rank}" aria-pressed="${decisions[r.rank]==='approve'}">✓ Looks useful</button><button data-review="revise" data-rank="${r.rank}" aria-pressed="${decisions[r.rank]==='revise'}">Needs revision</button></div></article>`).join('');
    const targets = [...new Set(rows.map(r=>r.target))].map(target=>`<article class="destination-card"><span class="report-kicker">VISIBLE SUGGESTED LINKS / ${rows.filter(r=>r.target===target).length}</span><a href="${esc(url(target))}" target="_blank" rel="noopener noreferrer">${esc(target)} ↗</a><p>Review the anchor wording before adding inbound links.</p></article>`).join('');
    view.innerHTML=`<p class="visible-count">${rows.length} ${report.preview?'visible':'saved'} suggestions${q?' match your search':''}. ${report.preview?'Additional suggestions remain locked.':''}</p>${(tab==='suggestions'?cards:targets)||'<div class="empty">No visible suggestions match this search.</div>'}${lock}`;
    view.querySelector('[data-unlock]')?.addEventListener('click',()=>report.sample?location.assign('/app/'):onUnlock?.());
    view.querySelectorAll('[data-review]').forEach(button=>button.addEventListener('click',()=>{decisions[button.dataset.rank]=button.dataset.review;try{localStorage.setItem(storageKey,JSON.stringify(decisions));}catch{}render();}));
  };
  search.addEventListener('input',render);
  root.querySelectorAll('[data-tab]').forEach(button=>button.addEventListener('click',()=>{tab=button.dataset.tab;root.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b===button)));render();}));
  root.querySelector('[data-guide]').onclick=()=>root.querySelector('dialog').showModal();
  root.querySelector('[data-back]')?.addEventListener('click',onBack);
  root.querySelectorAll('[data-file]').forEach(b=>b.onclick=()=>onDownload?.(b.dataset.file));
  root.querySelectorAll('[data-export]').forEach(button=>button.addEventListener('click',async()=>{
    const status=root.querySelector('.report-status'); button.disabled=true;status.textContent='Preparing your report…';
    try {
      const reviewNotes='\n## Editorial review choices\n\n'+report.suggestions.map(r=>`- Suggestion ${r.rank}: ${decisions[r.rank]||'Not reviewed'}`).join('\n')+'\n';
      if(button.dataset.export==='md') download(markdownReport(report)+reviewNotes,'text/markdown;charset=utf-8',slug(report)+'-handoff.md');
      else { const [{createPdf},font]=await Promise.all([import('./pdf-report.js'),fontData()]);createPdf(report,font,decisions).save(slug(report)+'-findings.pdf'); }
      status.textContent='Download ready. '+(report.preview?'Only visible suggestions are included.':'All saved suggestions are included.');
    } catch(e) {status.textContent='Could not create the export: '+e.message;} finally {button.disabled=false;}
  }));
  render();
}
