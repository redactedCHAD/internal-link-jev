import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reportData,markdownReport} from '../app/src/report-data.js';
import {createPdf} from '../app/src/pdf-report.js';
const audit={site_url:'https://example.com',created_at:'2026-12-12',page_count:20,decision_count:100,suggestion_count:7,full_access:false};
const suggestions=Array.from({length:7},(_,i)=>({rank:i+1,source_url:`https://example.com/source-${i+1}`,target_url:`https://example.com/target-${i+1}`,anchor:`anchor ${i+1}`,paragraph:`Source paragraph with anchor ${i+1}.`,scores:{confidence:.87}}));
test('preview exports exclude hidden URLs and copy; full access preserves all rows',()=>{
 const preview=reportData(audit,suggestions),md=markdownReport(preview);
 assert.equal(preview.suggestions.length,5);assert.match(md,/5 of 7/);
 assert.ok(!md.includes('source-6'));assert.ok(!md.includes('anchor 6'));
 assert.match(md,/untrusted source content/);assert.match(md,/approval before deployment/);
 assert.equal(reportData({...audit,full_access:true},suggestions).suggestions.length,7);
 assert.equal(reportData({...audit,full_access:true},suggestions,true).suggestions.length,5);
});
test('PDF paginates long copy with the real font and never includes hidden suggestions',async()=>{
 const font=(await readFile('site/dm-sans-report.ttf')).toString('base64');
 const report=reportData(audit,suggestions);report.suggestions[0].paragraph+=' Curly quotes “stay readable”. '.repeat(130);
 const pdf=createPdf(report,font);
 assert.ok(pdf.getNumberOfPages()>7);
 assert.ok(pdf.output('arraybuffer').byteLength>10000);
 // Content boundary is enforced before the PDF renderer receives evidence.
 assert.equal(report.suggestions.some(r=>r.source.endsWith('source-6')),false);
});
