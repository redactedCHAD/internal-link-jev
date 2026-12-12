/** Rebuild export previews without Auth, crawls or paid model calls. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {reportData,markdownReport} from '../app/src/report-data.js';
import {createPdf} from '../app/src/pdf-report.js';
const sample=JSON.parse(await readFile('site/sample-distropixel.json','utf8'));
const report=reportData(sample.audit,sample.suggestions,true);
const font=(await readFile('site/dm-sans-report.ttf')).toString('base64');
await mkdir('.local/report-previews',{recursive:true});
await writeFile('.local/report-previews/distropixel-findings.pdf',new Uint8Array(createPdf(report,font).output('arraybuffer')));
await writeFile('.local/report-previews/distropixel-handoff.md',markdownReport(report));
console.log('Preview PDF and Markdown generated from five saved suggestions.');
