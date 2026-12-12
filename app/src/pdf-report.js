import {jsPDF} from 'jspdf';

export function createPdf(report, fontBase64, decisions = {}) {
  const doc = new jsPDF({unit: 'mm', format: 'a4', compress: true});
  if (fontBase64) { doc.addFileToVFS('DM.ttf', fontBase64); doc.addFont('DM.ttf', 'DM', 'normal'); }
  const face = fontBase64 ? 'DM' : 'helvetica';
  const ink = '#191A17', muted = '#66685F', yellow = '#F5DC38';
  let y = 20;
  const page = () => {
    doc.setFillColor('#F4F0E5'); doc.rect(0, 0, 210, 297, 'F');
    doc.setFillColor(yellow); doc.roundedRect(18, 14, 9, 9, 2, 2, 'F');
    doc.setFont(face, 'normal'); doc.setTextColor(ink); doc.setFontSize(15); doc.text('P', 20.5, 20.5);
    doc.setFontSize(12); doc.text('pathworthy.', 31, 20.5);
    doc.setDrawColor('#D7D4C7'); doc.line(18, 29, 192, 29); y = 41;
  };
  const room = h => { if (y + h > 271) { doc.addPage(); page(); } };
  const text = (value, size = 10, color = ink, width = 174) => {
    // Baselines need extra space when the next block uses larger type.
    y += size * .17;
    doc.setFont(face, 'normal'); doc.setFontSize(size); doc.setTextColor(color);
    const lines = doc.splitTextToSize(String(value ?? '').replace(/\u0000/g, ''), width);
    const lineHeight = size * .48;
    for (const line of lines) { room(lineHeight); doc.setFont(face, 'normal'); doc.setFontSize(size); doc.setTextColor(color); doc.text(line, 18, y); y += lineHeight; }
    y += 3;
  };
  page();
  doc.setProperties({title: `Pathworthy findings - ${report.site}`, author: 'Pathworthy', subject: 'Internal link audit findings'});
  text(report.preview ? 'INTERNAL LINK AUDIT / PREVIEW' : 'INTERNAL LINK AUDIT / FULL REPORT', 9, muted);
  text('Good connections.\nA clear next step.', 30);
  text(report.site, 18); text(`Saved audit / ${report.date}${report.sample ? ' / DistroPixel sample' : ''}`, 10, muted);
  y += 6; room(35);
  const stats = [[report.pages, 'PAGES REVIEWED'], [report.total, 'SUGGESTIONS FOUND'], [report.suggestions.length, 'IN THIS REPORT']];
  stats.forEach(([n, label], i) => {
    const x = 18 + i * 59;
    doc.setFillColor(i === 2 ? yellow : '#FFFDF6'); doc.roundedRect(x, y, 56, 30, 2, 2, 'F');
    doc.setTextColor(ink); doc.setFontSize(22); doc.text(String(n), x + 5, y + 12);
    doc.setFontSize(7); doc.text(label, x + 5, y + 23);
  });
  y += 43;
  text('The finding', 17);
  text(`${report.total} proposed connections were found across ${report.pages} reviewed pages. Each connects an existing paragraph to a possible next destination. Review the wording and destination before implementation.`, 11, muted);
  if (report.preview) text(`Preview scope: only ${report.suggestions.length} suggestions are included. The remaining ${Math.max(0, report.total - report.suggestions.length)} are excluded from this file.`, 10);
  text('Recommended workflow', 17);
  text('1. Check that each destination addresses the specific paragraph.\n2. Confirm the anchor reads naturally and exists verbatim.\n3. Approve the edit, implement it, then verify the live link.', 11, muted);
  text('Method and limits', 17);
  text('Jev evaluates related destinations. Local rules apply confidence thresholds, spacing and page caps, then select existing words as anchors. Model confidence is not independently calibrated. These are review proposals, not proof of ranking improvement. No site edits have been made.', 10, muted);
  for (const r of report.suggestions) {
    doc.addPage(); page();
    text(`SUGGESTION ${String(r.rank).padStart(2, '0')} / REVIEW REQUIRED`, 9, muted);
    text(r.anchor, 23);
    text('SOURCE PAGE', 8, muted); text(r.source, 10);
    text('SUGGESTED DESTINATION', 8, muted); text(r.target, 10);
    if (r.confidence !== null) text(`Model confidence ${r.confidence.toFixed(2)} / estimate only`, 9, muted);
    y += 4; text('Existing paragraph', 16); text(r.paragraph, 12);
    y += 5; text('Before implementation', 16);
    text('Verify the destination, check the proposed anchor in context, and review the change with the site owner. Use the Markdown handoff for the developer checklist.', 10, muted);
  }
  doc.addPage(); page();
  text('Editorial review choices', 22);
  text('Recorded in this browser at export time. These choices do not publish changes.', 10, muted);
  for (const r of report.suggestions) text(`Suggestion ${r.rank}: ${decisions[r.rank] || 'Not reviewed'}`, 11);
  const count = doc.getNumberOfPages();
  for (let i = 1; i <= count; i++) {
    doc.setPage(i); doc.setFont(face, 'normal'); doc.setTextColor(muted); doc.setFontSize(8);
    doc.line(18, 279, 192, 279); doc.text(`${report.site} / ${report.preview ? 'Preview findings' : 'Audit findings'}`, 18, 286);
    doc.text(`${i} / ${count}`, 192, 286, {align: 'right'});
  }
  return doc;
}
