import { escapeHtml, type WorksheetItem } from './worksheetImport';

export interface WorksheetSettings {
  title: string;
  instructions: string;
  paper: 'A4' | 'Letter';
  mode: 'student' | 'key' | 'both';
  answerLines: number;
  onePerPage: boolean;
  nameDate: boolean;
  itemTitles: boolean;
}

export const DEFAULT_WORKSHEET_SETTINGS: WorksheetSettings = {
  title: 'Assessment worksheet', instructions: 'Read each question carefully and write your answers in the spaces provided.',
  paper: 'A4', mode: 'student', answerLines: 4, onePerPage: false, nameDate: true, itemTitles: false,
};

export function createWorksheetDocument(items: WorksheetItem[], settings: WorksheetSettings): string {
  const title = escapeHtml(settings.title.trim() || 'Assessment worksheet');
  const worksheet = `<section class="ws-student"><header class="ws-document-header"><h1>${title}</h1>${settings.nameDate ? '<div class="ws-name-date"><span>Name: __________________________</span><span>Date: __________________</span></div>' : ''}${settings.instructions.trim() ? `<p>${escapeHtml(settings.instructions).replace(/\n/g, '<br>')}</p>` : ''}</header>
${items.map((item, index) => `<article class="ws-question" lang="${escapeHtml(item.lang)}"><h2>Question ${index + 1}${settings.itemTitles ? ` · ${escapeHtml(item.title)}` : ''}</h2>${item.html}</article>`).join('\n')}</section>`;
  const answerKey = `<section class="ws-teacher"><header class="ws-document-header"><p class="ws-teacher-label">Teacher answer key</p><h1>${title}</h1><p>Answers below use the declared correct responses. Review custom scoring, randomized items, and any paper adaptations before use.</p></header>
${items.map((item, index) => `<article class="ws-key-question"><h2>Question ${index + 1} · ${escapeHtml(item.title)}</h2>${item.answers.length ? item.answers.map(answer => `<div class="ws-key-response"><strong>${escapeHtml(answer.response)}</strong><p>${answer.values.length ? answer.values.map(escapeHtml).join(answer.cardinality === 'ordered' ? ' → ' : '; ') : 'No declared correct response. Manual review required.'}</p>${answer.mapping.length ? `<p class="ws-mapping"><strong>Scoring mapping:</strong> ${answer.mapping.map(escapeHtml).join('; ')}</p>` : ''}</div>`).join('') : '<p>No declared correct response. Manual review required.</p>'}${item.warnings.length ? `<ul class="ws-key-warnings">${item.warnings.map(warning => `<li>${escapeHtml(warning)}</li>`).join('')}</ul>` : ''}</article>`).join('\n')}</section>`;

  return `<!doctype html>
<html lang="en" data-worksheet="true"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob: https: http:; style-src 'unsafe-inline'; font-src 'none'; base-uri 'none'; form-action 'none'">
<title>${title}${settings.mode === 'key' ? ' — Answer key' : ''}</title>
<style>
@page { size: ${settings.paper}; margin: 15mm; }
* { box-sizing: border-box; }
body { margin: 0 auto; padding: 24px; max-width: ${settings.paper === 'A4' ? '180mm' : '186mm'}; color: #17212d; background: #fff; font: 11pt/1.6 Arial, 'Noto Sans', sans-serif; overflow-wrap: anywhere; }
h1 { margin: 0 0 14pt; font-size: 20pt; line-height: 1.25; }
h2 { margin: 0 0 9pt; font-size: 12pt; break-after: avoid; }
h3, h4, h5, h6 { font-size: 11pt; margin: 8pt 0; break-after: avoid; }
p { margin: 6pt 0; orphans: 3; widows: 3; }
.ws-document-header { margin-bottom: 22pt; padding-bottom: 14pt; border-bottom: 1pt solid #536173; }
.ws-name-date { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12pt; margin: 14pt 0; }
.ws-question { padding-bottom: 18pt; margin-bottom: 18pt; border-bottom: .5pt solid #c5cbd2; break-inside: avoid-page; }
.ws-question:last-child { border-bottom: none; }
.ws-question h1 { font-size: 14pt; }
.ws-prompt { margin: 7pt 0; }
.ws-instruction { font-size: 9pt; color: #46505e; }
.ws-choices { padding: 0; list-style: none; margin: 8pt 0; }
.ws-choices li { display: flex; gap: 7pt; align-items: baseline; margin: 7pt 0; break-inside: avoid; }
.ws-choice-mark { display: inline-block; min-width: 13pt; }
.ws-blank { display: inline-block; margin: 0 3pt; white-space: nowrap; }
.ws-inline-choice { font-size: 10pt; }
.ws-word-bank { border: .5pt solid #87909a; padding: 7pt 10pt; }
.ws-hottext { text-decoration: underline; text-underline-offset: 3pt; }
.ws-answer-space { height: ${Math.max(1, Math.min(12, settings.answerLines)) * 24}pt; background: repeating-linear-gradient(to bottom, transparent 0, transparent 23pt, #aeb6bf 23pt, #aeb6bf 24pt); print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.ws-drawing-space { min-height: 120pt; border: .5pt solid #87909a; margin-top: 12pt; }
.ws-match { width: 100%; border-collapse: collapse; margin: 10pt 0; }
th, td { padding: 7pt; border: .5pt solid #87909a; text-align: left; vertical-align: top; }
thead { display: table-header-group; } tr { break-inside: avoid; }
img, svg { max-width: 100%; height: auto; } img { display: block; margin: 9pt 0; }
math { font-size: 1.1em; }
pre { white-space: pre-wrap; font-size: 9pt; }
.ws-passage { margin-bottom: 16pt; padding-bottom: 12pt; border-bottom: .5pt solid #87909a; }
.ws-adaptation, .ws-missing-image { font-size: 10pt; font-style: italic; }
.ws-teacher-label { font-weight: bold; text-transform: uppercase; letter-spacing: .06em; font-size: 10pt; }
.ws-key-question { margin-bottom: 18pt; break-inside: avoid-page; }
.ws-key-response { margin: 8pt 0; }
.ws-key-response > strong { font-size: 9pt; }
.ws-key-warnings, .ws-mapping { font-size: 9pt; color: #46505e; }
${settings.onePerPage ? '.ws-question + .ws-question { break-before: page; }' : ''}
${settings.mode === 'both' ? '.ws-teacher { break-before: page; margin-top: 30pt; }' : ''}
@media print { body { padding: 0; max-width: none; } .ws-teacher { margin-top: 0; } a { color: inherit; text-decoration: none; } }
@media screen and (max-width: 500px) { body { padding: 16px; } .ws-name-date { font-size: 9pt; } }
</style></head><body>${settings.mode === 'student' ? worksheet : settings.mode === 'key' ? answerKey : worksheet + answerKey}</body></html>`;
}
