import { unzip } from './qtiRendererEngine';

export interface WorksheetAnswer { response: string; cardinality: string; values: string[]; mapping: string[] }
export interface WorksheetItem {
  key: string;
  identifier: string;
  title: string;
  lang: string;
  html: string;
  answers: WorksheetAnswer[];
  warnings: string[];
}
export interface WorksheetImport { items: WorksheetItem[]; urls: string[]; warnings: string[] }

export const kind = (node: Element) => node.localName.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/^qti-/, '');
const children = (node: Element, name: string) => [...node.children].filter(child => kind(child) === name);
const descendants = (node: Element, name: string) => [...node.getElementsByTagName('*')].filter(child => kind(child) === name);
export const attr = (node: Element, name: string) => node.getAttribute(name) ?? node.getAttribute(name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()));
const plain = (node: Element) => (node.textContent ?? '').replace(/\s+/g, ' ').trim();
export const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MATH = 'http://www.w3.org/1998/Math/MathML';
const SVG = 'http://www.w3.org/2000/svg';
const HTML_TAGS = new Set('p div span b i em strong small u s sub sup br hr ul ol li dl dt dd table thead tbody tfoot tr td th caption blockquote q cite code pre h1 h2 h3 h4 h5 h6 figure figcaption abbr ruby rt rp bdi bdo'.split(' '));
const VECTOR_TAGS = new Set('svg g use path circle ellipse rect line polyline polygon text tspan defs linearGradient radialGradient stop clipPath title desc'.split(' '));
const VECTOR_ATTRS = new Set('id href xlink:href viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points fill fill-opacity stroke stroke-width stroke-linecap stroke-linejoin opacity transform offset stop-color stop-opacity font-size text-anchor'.split(' '));
const DROP = new Set('script style link meta iframe embed form input button select textarea feedback-block feedback-inline modal-feedback template-block template-inline catalog catalog-info companion-materials-info'.split(' '));

function resolve(base: string, href: string): string {
  const parts = base.split('/').slice(0, -1);
  let decoded = href.split(/[?#]/)[0];
  try { decoded = decodeURIComponent(decoded); } catch { /* keep literal paths */ }
  for (const part of decoded.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

function parseXml(text: string): Document {
  if (/<!DOCTYPE/i.test(text)) throw Error('Remove the DOCTYPE declaration before importing.');
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const error = doc.getElementsByTagName('parsererror')[0];
  if (error) throw Error(`Invalid XML: ${plain(error).slice(0, 180)}`);
  return doc;
}

function decode(data: Uint8Array): string {
  const encoding = data[0] === 255 && data[1] === 254 ? 'utf-16le' : data[0] === 254 && data[1] === 255 ? 'utf-16be' : /encoding=["']([\w-]+)/.exec(new TextDecoder().decode(data.slice(0, 200)))?.[1] ?? 'utf-8';
  return new TextDecoder(encoding).decode(data);
}

export function createWorksheet(files: Map<string, Uint8Array>): WorksheetImport {
  const result: WorksheetImport = { items: [], urls: [], warnings: [] };
  const docs = new Map<string, Document>();
  const assetCache = new Map<string, string>();
  try {
    for (const [path, data] of files) {
      if (!/\.xml$/i.test(path)) continue;
      try { docs.set(path, parseXml(decode(data))); }
      catch (error) { result.warnings.push(`${path}: ${error instanceof Error ? error.message : 'Could not read XML.'}`); }
    }
    const available = [...docs].flatMap(([path, doc]) => {
      const root = doc.documentElement;
      return (kind(root) === 'assessment-item' ? [root] : descendants(root, 'assessment-item')).map(root => ({ path, root }));
    });
    const ordered: typeof available = [];
    const test = [...docs].find(([, doc]) => kind(doc.documentElement) === 'assessment-test');
    if (test) {
      for (const ref of descendants(test[1].documentElement, 'assessment-item-ref')) {
        const path = resolve(test[0], attr(ref, 'href') ?? '');
        const item = available.find(item => item.path === path);
        if (item) ordered.push(item);
        else result.warnings.push(`Referenced item not found: ${path}. Include the test's item files or upload the whole ZIP package.`);
      }
      result.warnings.push('Test items follow reference order. Random selection, branching, and adaptive rules are not applied to paper worksheets.');
    }
    ordered.push(...available.filter(item => !ordered.includes(item)));
    if (!ordered.length) throw Error(result.warnings.join('\n') || 'No QTI 2.1, 2.2, or 3.0 assessment items found. A test file needs its referenced item files.');

    const asset = (path: string, href: string, warnings: string[]): string | null => {
      if (/^(https?:\/\/|data:image\/(?:png|jpeg|gif|webp|svg\+xml)[;,])/i.test(href)) return href;
      if (/^[a-z][\w+.-]*:/i.test(href) || href.startsWith('//')) return null;
      const target = resolve(path, href);
      if (assetCache.has(target)) return assetCache.get(target)!;
      const data = files.get(target);
      if (!data) { warnings.push(`Image not found: ${target}. Upload it with the XML or use a ZIP containing its assets.`); return null; }
      const ext = target.split('.').pop()?.toLowerCase();
      const mime: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };
      if (!ext || !mime[ext]) { warnings.push(`Image format not supported: ${target}`); return null; }
      const url = URL.createObjectURL(new Blob([data.slice().buffer], { type: mime[ext] }));
      result.urls.push(url); assetCache.set(target, url); return url;
    };

    ordered.forEach(({ path, root }, itemIndex) => {
      const warnings: string[] = [];
      const body = children(root, 'item-body')[0];
      if (!body) { result.warnings.push(`${path}: item ${attr(root, 'identifier') ?? itemIndex + 1} has no item body and was skipped.`); return; }
      const labels = new Map<string, Map<string, string>>();
      let blankNumber = 0;
      const gapLabels = new Map<Element, string>();
      const renderChildren = (node: Element, source = path): string => [...node.childNodes].map(child => render(child, source)).join('');
      const prompt = (node: Element, source: string) => children(node, 'prompt').map(child => `<div class="ws-prompt">${renderChildren(child, source)}</div>`).join('');
      const choices = (node: Element, tag: string, source: string, ordered = false): string => {
        const map = labels.get(attr(node, 'response-identifier') ?? '') ?? new Map<string, string>();
        labels.set(attr(node, 'response-identifier') ?? '', map);
        return `<ol class="ws-choices">${children(node, tag).map((child, index) => {
          const label = String.fromCharCode(65 + index);
          map.set(attr(child, 'identifier') ?? '', `${label}. ${plain(child)}`);
          return `<li><span class="ws-choice-mark">${ordered ? '____' : '□'}</span><strong>${label}.</strong> ${renderChildren(child, source)}</li>`;
        }).join('')}</ol>`;
      };
      function render(node: Node, source: string): string {
        if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.textContent ?? '');
        if (node.nodeType !== Node.ELEMENT_NODE) return '';
        const element = node as Element;
        const name = kind(element);
        if (DROP.has(name) || /^(feedback|template)-/.test(name)) return '';
        if (name === 'rubric-block' && !(attr(element, 'view') ?? '').split(/\s+/).includes('candidate')) return '';
        const rid = attr(element, 'response-identifier') ?? '';
        if (name === 'choice-interaction' || name === 'order-interaction' || name === 'associate-interaction') {
          const order = name === 'order-interaction';
          return `<div class="ws-interaction">${prompt(element, source)}${name === 'choice-interaction' ? `<p class="ws-instruction">${(attr(element, 'max-choices') ?? '1') === '1' ? 'Choose one answer.' : 'Select all that apply.'}</p>` : ''}${choices(element, name === 'associate-interaction' ? 'simple-associable-choice' : 'simple-choice', source, order)}${name === 'associate-interaction' ? '<p>Pairs: __________________________________________________</p>' : ''}</div>`;
        }
        if (name === 'text-entry-interaction' || name === 'gap') {
          const label = String(++blankNumber); gapLabels.set(element, label);
          return `<span class="ws-blank">(${label}) __________</span>`;
        }
        if (name === 'inline-choice-interaction') {
          const map = new Map<string, string>(); labels.set(rid, map);
          const options = children(element, 'inline-choice').map(child => { map.set(attr(child, 'identifier') ?? '', plain(child)); return renderChildren(child, source); });
          return `<span class="ws-inline-choice">________ (${options.join(' / ')})</span>`;
        }
        if (name === 'extended-text-interaction') return `${prompt(element, source)}<div class="ws-answer-space" aria-label="Written answer space"></div>`;
        if (name === 'hottext') return `<span class="ws-hottext">${renderChildren(element, source)}</span>`;
        if (name === 'hottext-interaction') return `${prompt(element, source)}${[...element.children].filter(child => kind(child) !== 'prompt').map(child => render(child, source)).join('')}`;
        if (name === 'gap-match-interaction') {
          const bank = [...element.children].filter(child => ['gap-text', 'gap-img'].includes(kind(child))).map(child => renderChildren(child, source)).join(' · ');
          return `${prompt(element, source)}<p class="ws-word-bank"><strong>Word bank:</strong> ${bank}</p>${[...element.children].filter(child => !['prompt', 'gap-text', 'gap-img'].includes(kind(child))).map(child => render(child, source)).join('')}`;
        }
        if (name === 'match-interaction') {
          const sets = children(element, 'simple-match-set').map(set => children(set, 'simple-associable-choice'));
          const map = new Map<string, string>(); labels.set(rid, map);
          const rowCount = Math.max(sets[0]?.length ?? 0, sets[1]?.length ?? 0);
          return `${prompt(element, source)}<p class="ws-instruction">Write matching pairs.</p><table class="ws-match"><thead><tr><th>Set A</th><th>Set B</th></tr></thead><tbody>${Array.from({ length: rowCount }, (_, index) => `<tr>${[0, 1].map(side => {
            const child = sets[side]?.[index]; if (!child) return '<td></td>';
            const label = side === 0 ? String.fromCharCode(65 + index) : String(index + 1);
            map.set(attr(child, 'identifier') ?? '', `${label}. ${plain(child)}`);
            return `<td><strong>${label}.</strong> ${renderChildren(child, source)}${side === 0 ? ' _____' : ''}</td>`;
          }).join('')}</tr>`).join('')}</tbody></table>`;
        }
        if (name === 'slider-interaction') return `${prompt(element, source)}<p>Choose a value from ${escapeHtml(attr(element, 'lower-bound') ?? '0')} to ${escapeHtml(attr(element, 'upper-bound') ?? '100')} (step ${escapeHtml(attr(element, 'step') ?? '1')}): __________</p>`;
        if (name === 'media-interaction' || name === 'upload-interaction' || name === 'custom-interaction' || name === 'portable-custom-interaction') {
          warnings.push(`${name} requires a digital activity; provide an equivalent paper task.`);
          return `${prompt(element, source)}<p class="ws-adaptation">[Digital activity: ${escapeHtml(name)}. Teacher adaptation required.]</p>`;
        }
        if (name === 'end-attempt-interaction') return '';
        if (name.endsWith('-interaction')) {
          const supported = /^(hotspot|select-point|graphic-order|graphic-associate|graphic-gap-match|drawing)-interaction$/.test(name);
          warnings.push(`${name}: ${supported ? 'answer by marking the diagram; check the paper instructions.' : 'check the paper adaptation before printing.'}`);
          const bank = [...element.children].filter(child => ['gap-text', 'gap-img'].includes(kind(child))).map(child => renderChildren(child, source));
          return `${prompt(element, source)}${bank.length ? `<div class="ws-word-bank"><strong>Labels:</strong> ${bank.join(' · ')}</div>` : ''}${[...element.children].filter(child => ['img', 'object', 'svg', 'picture'].includes(kind(child))).map(child => render(child, source)).join('')}<p class="ws-instruction">${supported ? 'Mark your answer on the diagram.' : 'Teacher adaptation required.'}</p>${name === 'drawing-interaction' ? '<div class="ws-drawing-space"></div>' : ''}`;
        }
        if (name === 'img' || name === 'object') {
          const href = attr(element, name === 'object' ? 'data' : 'src') ?? '';
          const alt = attr(element, 'alt') ?? attr(element, 'aria-label') ?? (name === 'object' ? plain(element) : '') ?? 'Diagram';
          const url = asset(source, href, warnings);
          return url ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt || 'Diagram')}"${/^\d+$/.test(attr(element, 'width') ?? '') ? ` width="${attr(element, 'width')}"` : ''}/>` : `<span class="ws-missing-image">[Image unavailable: ${escapeHtml(alt || href)}]</span>`;
        }
        if (name === 'audio' || name === 'video') { warnings.push('Audio/video was omitted from the paper worksheet. Supply a transcript or equivalent instructions.'); return '<p>[Media omitted — teacher adaptation required.]</p>'; }
        if (name === 'printed-variable') { warnings.push('A printed variable requires template processing; replace its placeholder before printing.'); return '[template variable]'; }
        if (element.namespaceURI === MATH || element.namespaceURI === SVG) {
          if (element.namespaceURI === SVG && !VECTOR_TAGS.has(element.localName)) return '';
          if (element.namespaceURI === MATH && !/^(math|m[a-z]+|semantics|annotation)$/.test(element.localName)) return '';
          if (element.localName === 'annotation') return '';
          const attributes = [...element.attributes].filter(a => {
            if (element.namespaceURI === SVG) {
              if (!VECTOR_ATTRS.has(a.name)) return false;
              if (a.name === 'href' || a.name === 'xlink:href') return /^#[\w.-]+$/.test(a.value);
              if (/url\s*\(/i.test(a.value)) return /^url\(\s*#[\w.-]+\s*\)$/.test(a.value);
            } else if (!/^(display|mathvariant|mathsize|stretchy|fence|separator|accent|accentunder|linethickness|columnalign|rowalign|rowspan|columnspan|notation|aria-label)$/.test(a.name)) return false;
            return !/url\s*\(|javascript:|https?:/i.test(a.value);
          }).map(a => ` ${a.name === 'xlink:href' ? 'href' : a.name}="${escapeHtml(a.value)}"`).join('');
          return `<${element.localName}${attributes}${['math', 'svg'].includes(element.localName) ? ` xmlns="${element.namespaceURI}"` : ''}>${renderChildren(element, source)}</${element.localName}>`;
        }
        const tag = HTML_TAGS.has(name) ? name : 'span';
        const attributes = ['colspan', 'rowspan', 'dir', 'lang'].map(a => element.hasAttribute(a) ? ` ${a}="${escapeHtml(element.getAttribute(a)!)}"` : '').join('');
        return `<${tag}${attributes}>${renderChildren(element, source)}${['br', 'hr'].includes(tag) ? '' : `</${tag}>`}`;
      }

      let html = '';
      for (const ref of children(root, 'assessment-stimulus-ref')) {
        const target = resolve(path, attr(ref, 'href') ?? '');
        const stimulus = docs.get(target)?.documentElement;
        const stimulusBody = stimulus && children(stimulus, 'stimulus-body')[0];
        if (stimulusBody) html += `<div class="ws-passage">${renderChildren(stimulusBody, target)}</div>`;
        else warnings.push(`Shared passage not found: ${target}.`);
      }
      html += renderChildren(body);
      if (children(root, 'template-processing').length) warnings.push('Randomized template processing is not evaluated. Review all variable content.');
      if (descendants(body, 'style').length || children(root, 'stylesheet').length) warnings.push('Custom item styles are replaced by the paper worksheet layout. Review diagram sizing and layout.');
      if ([...body.getElementsByTagName('*')].some(node => attr(node, 'shuffle') === 'true')) warnings.push('Choices are printed in authored order; digital shuffling is not applied.');
      if (attr(root, 'adaptive') === 'true') warnings.push('Adaptive behavior is not available on paper.');
      const answers = children(root, 'response-declaration').map(declaration => {
        const rid = attr(declaration, 'identifier') ?? 'Response';
        const map = labels.get(rid);
        const readable = (id: string) => {
          if (map?.has(id)) return map.get(id)!;
          const choice = [...body.getElementsByTagName('*')].find(node => attr(node, 'identifier') === id);
          if (!choice) return id;
          if (kind(choice) === 'gap') return `blank ${gapLabels.get(choice) ?? id}`;
          const coords = attr(choice, 'coords');
          return attr(choice, 'hotspot-label') ?? (plain(choice) || (coords ? `${id} (${coords})` : id));
        };
        const type = attr(declaration, 'base-type');
        const valueLabel = (value: string) => type === 'pair' || type === 'directedPair' ? value.trim().split(/\s+/).map(readable).join(' → ') : type === 'identifier' ? readable(value) : value;
        const correct = children(declaration, 'correct-response')[0];
        const mapping = children(declaration, 'mapping')[0];
        return { response: rid, cardinality: attr(declaration, 'cardinality') ?? 'single', values: correct ? children(correct, 'value').map(value => valueLabel(plain(value))) : [], mapping: mapping ? children(mapping, 'map-entry').map(entry => `${valueLabel(attr(entry, 'map-key') ?? '')}: ${attr(entry, 'mapped-value') ?? '0'} points`) : [] };
      });
      result.items.push({ key: `${path}:${itemIndex}`, identifier: attr(root, 'identifier') ?? `item-${itemIndex + 1}`, title: attr(root, 'title') ?? 'Untitled item', lang: root.getAttribute('xml:lang') ?? 'en', html, answers, warnings: [...new Set(warnings)] });
    });
    if (!result.items.length) throw Error('No printable item bodies found.');
    return result;
  } catch (error) { result.urls.forEach(url => URL.revokeObjectURL(url)); throw error; }
}

export async function readWorksheetFiles(files: File[]): Promise<WorksheetImport> {
  const sources = new Map<string, Uint8Array>();
  for (const file of files) {
    if (file.size > 50 * 1024 * 1024) throw Error(`${file.name} is over 50 MB. Use a smaller file.`);
    if (/\.zip$/i.test(file.name)) {
      let entries: Map<string, Uint8Array>;
      try { entries = await unzip(await file.arrayBuffer()); }
      catch (error) { throw Error(`${file.name}: ${error instanceof RangeError ? 'This ZIP is damaged or incomplete.' : error instanceof Error ? error.message : 'Could not open this ZIP.'}`); }
      for (const [name, data] of entries) {
        if (sources.has(name)) throw Error(`Duplicate package path: ${name}. Import these packages separately.`);
        sources.set(name, data);
      }
    } else {
      const path = file.webkitRelativePath || file.name;
      if (sources.has(path)) throw Error(`Duplicate file name: ${path}`);
      sources.set(path, new Uint8Array(await file.arrayBuffer()));
    }
  }
  return createWorksheet(sources);
}
