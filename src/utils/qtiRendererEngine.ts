type QtiValue = { c: string; b: string; v: (string | number | boolean)[] } | null;

interface MappingEntry {
    k: string;
    v: number;
    cs: boolean;
}

interface Declaration {
    id: string;
    c: string;
    b: string;
    el?: Element;
    def: QtiValue;
    correct: QtiValue;
    normalMax?: number | null;
    mapping?: {
        def: number;
        lo: number | null;
        hi: number | null;
        entries: MappingEntry[];
    };
}

interface ItemState {
    res: Record<string, QtiValue>;
    out: Record<string, QtiValue>;
}

interface ItemResult {
    score?: number;
    max: number | null;
    why?: string;
    correct: boolean | null;
}

interface QtiItem {
    path: string;
    root: Element;
    text: string;
    id: string;
    title: string;
    lang: string;
    adaptive: boolean;
    res: Record<string, Declaration>;
    out: Record<string, Declaration>;
    tpl: Record<string, Declaration>;
    warn: Set<string>;
    labels: Record<string, string>;
    order: Record<string, string[]>;
    attempts: number;
    checks: (() => string | null)[];
    pre: (() => void)[];
    st: ItemState;
    result: ItemResult | null;
}

interface QtiPackage {
    files: Map<string, Uint8Array>;
    docs: Map<string, { text: string; doc: Document }>;
    urls: Map<string, string>;
    items: QtiItem[];
}

interface SpeechMeta {
    skip?: boolean;
    keep?: boolean;
    audio?: string | null;
    text?: string;
    brk?: number;
}

interface RenderCtx {
    it: QtiItem;
    base: string;
    cats: Map<string, SpeechMeta>;
    review?: boolean;
    gaps?: Map<string, { el: HTMLElement; max: number }>;
    hot?: { rid: string; d: Declaration; max: number; els: HTMLElement[] };
}

interface TtsRun {
    s: number;
    e: number;
    el?: Element;
    node?: Text;
}

interface TtsSegment {
    text: string;
    off: number;
    runs: TtsRun[];
    lang: string;
    audio?: string | null;
    alt?: string;
    pause?: number;
    failed?: boolean;
}

const MAX_ZIP = 300 * 1024 * 1024;
const MIME: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    webp: 'image/webp',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    mp4: 'video/mp4',
    webm: 'video/webm',
    vtt: 'text/vtt',
};

const OPS: Record<string, string> = {
    '+': 'plus', '-': 'minus', '−': 'minus', '×': 'times', '⋅': 'times', '·': 'times',
    '÷': 'divided by', '/': 'divided by', '=': 'equals', '≠': 'is not equal to',
    '<': 'is less than', '>': 'is greater than', '≤': 'is less than or equal to',
    '≥': 'is greater than or equal to', '±': 'plus or minus', '(': 'open bracket',
    ')': 'close bracket', 'π': 'pi', '∞': 'infinity', '°': 'degrees', '%': 'percent',
    '\u2061': '', '\u2062': '',
};

const TAGS = new Set(
    'p div span b i em strong small u s sub sup br hr ul ol li dl dt dd table thead tbody tfoot tr td th caption colgroup col blockquote q cite code pre kbd samp var h1 h2 h3 h4 h5 h6 figure figcaption abbr ins del mark time ruby rt rp bdi bdo button'.split(' ')
);
const TO_DIV = new Set('section article aside header footer nav main address content-body item-body stimulus-body'.split(' '));
const DROP = new Set('script link meta iframe embed form catalog-info companion-materials-info template-inline template-block'.split(' '));
const UNSAFE_CSS = /expression\s*\(|-moz-binding|javascript\s*:|vbscript\s*:/i;
const SAFE_URL = /url\s*\(\s*(['"]?)(?!https:\/\/|data:image\/|#)[^)]+\1\s*\)/i;
const MNS = 'http://www.w3.org/1998/Math/MathML';
const SNS = 'http://www.w3.org/2000/svg';
const BLOCK_Q = ['choice-interaction', 'match-interaction', 'gap-match-interaction', 'graphic-gap-match-interaction', 'hotspot-interaction', 'order-interaction', 'hottext-interaction', 'slider-interaction'];
const WORDS: Record<string, string[]> = {
    en: ['Option', 'blank', 'Image', 'Choices'],
    hi: ['विकल्प', 'रिक्त स्थान', 'चित्र', 'विकल्प'],
    es: ['Opción', 'espacio en blanco', 'Imagen', 'Opciones'],
    fr: ['Option', 'espace vide', 'Image', 'Choix'],
    de: ['Option', 'Lücke', 'Bild', 'Auswahl'],
};
const BLOCKS = new Set('p div ul ol li dl dt dd table thead tbody tr td th caption blockquote pre h1 h2 h3 h4 h5 h6 figure figcaption label'.split(' '));
const TEXT_SEL = '.x-prompt,.x-choice,.x-tile,p,h1,h2,h3,h4,h5,h6,li,th,td,blockquote,figcaption,div';
const INNER_SEL = 'p,h1,h2,h3,h4,h5,h6,li,table,blockquote,.x-prompt,.x-choice';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const nice = (x: number) => String(Math.round(x * 100) / 100);
const kebab = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const camel = (s: string) => s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
const kind = (el: Element) => kebab(el.localName).replace(/^qti-/, '');
const at = (el: Element, n: string) => el.getAttribute(n) ?? el.getAttribute(camel(n));
const kids = (el: Element, n?: string) => [...el.children].filter(c => !n || kind(c) === n);
const all = (el: Element | Document, n: string) => [...el.getElementsByTagName('*')].filter(c => kind(c) === n);
const prim = (l?: string | null) => (l || '').toLowerCase().split(/[-_]/)[0];

function h<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Record<string, unknown> = {},
    ...ch: (Node | string | null | undefined)[]
): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') e.className = String(v);
        else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener);
        else if (typeof v !== 'string' && k in e) (e as unknown as Record<string, unknown>)[k] = v;
        else e.setAttribute(k, v === true ? '' : String(v));
    }
    e.append(...ch.filter((x): x is Node | string => x != null));
    return e;
}

const store = {
    get<T>(k: string, d: T): T {
        try {
            return (JSON.parse(localStorage.getItem(k) || 'null') as T | null) ?? d;
        } catch {
            return d;
        }
    },
    set(k: string, v: unknown) {
        try {
            localStorage.setItem(k, JSON.stringify(v));
        } catch { /* ignore storage errors */ }
    },
};

function parseXML(text: string): Document {
    text = text.replace(/^\uFEFF/, '').trimStart().replace(/<!DOCTYPE[^>[\]]*(\[[\s\S]*?\])?\s*>/i, '');
    const ta = document.createElement('textarea');
    text = text.replace(/&([A-Za-z]\w*);/g, (m, n: string) => {
        if (/^(amp|lt|gt|quot|apos)$/.test(n)) return m;
        ta.innerHTML = m;
        const val = ta.value;
        if (val === m) return m;
        return val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    });
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const bad = doc.getElementsByTagName('parsererror')[0];
    if (bad) throw Error('The XML is not valid. ' + clean(bad.textContent || '').slice(0, 240));
    return doc;
}

function decodeBytes(u8: Uint8Array): string {
    if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8);
    if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8);
    const enc = /encoding=["']([\w-]+)/.exec(new TextDecoder('latin1').decode(u8.slice(0, 200)))?.[1];
    try {
        return new TextDecoder(enc && !/^utf-?16/i.test(enc) ? enc : 'utf-8').decode(u8);
    } catch {
        return new TextDecoder().decode(u8);
    }
}

export async function unzip(buf: ArrayBuffer): Promise<Map<string, Uint8Array>> {
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);
    const out = new Map<string, Uint8Array>();
    let p = buf.byteLength - 22;
    const min = Math.max(0, p - 65535);
    while (p >= min && dv.getUint32(p, true) !== 0x06054b50) p--;
    if (p < min) throw Error('This is not a readable ZIP file.');
    const n = dv.getUint16(p + 10, true);
    let o = dv.getUint32(p + 16, true);
    let total = 0;
    for (let i = 0; i < n; i++) {
        if (dv.getUint32(o, true) !== 0x02014b50) throw Error('The ZIP file is damaged.');
        const flags = dv.getUint16(o + 8, true);
        const method = dv.getUint16(o + 10, true);
        const size = dv.getUint32(o + 20, true);
        const nl = dv.getUint16(o + 28, true);
        const xl = dv.getUint16(o + 30, true);
        const cl = dv.getUint16(o + 32, true);
        const lo = dv.getUint32(o + 42, true);
        const name = new TextDecoder().decode(u8.subarray(o + 46, o + 46 + nl)).replace(/\\/g, '/');
        o += 46 + nl + xl + cl;
        if (name.endsWith('/') || name.startsWith('__MACOSX')) continue;
        if (flags & 1) throw Error('Password-protected ZIP files are not supported.');
        const s = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
        const raw = u8.slice(s, s + size);
        let data = raw;
        if (method === 8) {
            if (!('DecompressionStream' in window)) throw Error('This browser cannot open ZIP files. Please update it.');
            const rd = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
            const parts: Uint8Array[] = [];
            let len = 0;
            for (; ;) {
                const { done, value } = await rd.read();
                if (done) break;
                len += value.length;
                if (total + len > MAX_ZIP) {
                    await rd.cancel();
                    throw Error('The unpacked package is over 300 MB.');
                }
                parts.push(value);
            }
            data = new Uint8Array(len);
            let q = 0;
            for (const x of parts) {
                data.set(x, q);
                q += x.length;
            }
        } else if (method !== 0) {
            throw Error('The ZIP uses an unsupported compression method.');
        }
        total += data.length;
        if (total > MAX_ZIP) throw Error('The unpacked package is over 300 MB.');
        out.set(name, data);
    }
    return out;
}

function resolvePath(base: string, href: string): string {
    href = href.split(/[?#]/)[0];
    try { href = decodeURIComponent(href); } catch { /* ignore */ }
    const out = href.startsWith('/') ? [] : base.split('/').slice(0, -1);
    for (const s of href.split('/')) {
        if (s === '..') out.pop();
        else if (s && s !== '.') out.push(s);
    }
    return out.join('/');
}

const conv = (b: string, s: string | number | boolean): string | number | boolean =>
    b === 'integer' || b === 'float' ? Number(s) : b === 'boolean' ? /^(true|1)$/.test(String(s).trim()) : String(s);

const mk = (c: string, b: string, v: (string | number | boolean)[]): QtiValue => (v.length ? { c, b, v } : null);

function declare(el: Element): Declaration {
    const c = at(el, 'cardinality') || 'single';
    const b = at(el, 'base-type') || 'string';
    const m = kids(el, 'mapping')[0];
    const vals = (n: string) => {
        const x = kids(el, n)[0];
        return x ? mk(c, b, kids(x, 'value').map(v => conv(b, clean(v.textContent || '')))) : null;
    };
    const nm = (x: Element, n: string) => (at(x, n) == null ? null : Number(at(x, n)));
    return {
        id: at(el, 'identifier') || '',
        c,
        b,
        el,
        def: vals('default-value'),
        correct: vals('correct-response'),
        normalMax: nm(el, 'normal-maximum'),
        mapping: m
            ? {
                def: nm(m, 'default-value') || 0,
                lo: nm(m, 'lower-bound'),
                hi: nm(m, 'upper-bound'),
                entries: kids(m, 'map-entry').map(e => ({
                    k: at(e, 'map-key') || '',
                    v: Number(at(e, 'mapped-value')),
                    cs: at(e, 'case-sensitive') !== 'false',
                })),
            }
            : undefined,
    };
}

function outDefaults(it: QtiItem): Record<string, QtiValue> {
    const o: Record<string, QtiValue> = {};
    for (const d of Object.values(it.out)) {
        o[d.id] = d.def ?? (d.c === 'single' && (d.b === 'float' || d.b === 'integer') ? mk('single', d.b, [0]) : null);
    }
    return o;
}

function resetItem(it: QtiItem) {
    it.st = { res: {}, out: outDefaults(it) };
    for (const d of Object.values(it.res)) it.st.res[d.id] = d.def;
    it.result = null;
    it.order = {};
}

function makeItem(path: string, text: string, doc = parseXML(text)): QtiItem {
    const root = doc.documentElement;
    const k = kind(root);
    if (k === 'questestinterop') throw Error('This is QTI 1.2. Use QTI 2.1, 2.2 or 3.0.');
    if (k === 'assessment-test') throw Error('This is a test file that points to other files. Open the whole package as a .zip.');
    if (k !== 'assessment-item' && k !== 'assessment-stimulus') throw Error(`Expected a QTI item, but found <${root.localName}>.`);
    const it: QtiItem = {
        path,
        root,
        text,
        id: at(root, 'identifier') || path,
        title: at(root, 'title') || '',
        lang: root.getAttribute('xml:lang') || root.getAttribute('lang') || 'en',
        adaptive: at(root, 'adaptive') === 'true',
        res: {},
        out: {},
        tpl: {},
        warn: new Set(),
        labels: {},
        order: {},
        attempts: 0,
        checks: [],
        pre: [],
        st: { res: {}, out: {} },
        result: null,
    };
    for (const [n, t] of [['response-declaration', 'res'], ['outcome-declaration', 'out'], ['template-declaration', 'tpl']] as const) {
        for (const e of kids(root, n)) {
            const d = declare(e);
            it[t][d.id] = d;
        }
    }
    if (kids(root, 'template-processing').length) it.warn.add('Randomised (template) values are not calculated; default values are shown.');
    if (it.adaptive) it.warn.add('Adaptive item: end-attempt buttons are not supported.');
    resetItem(it);
    return it;
}

/* ===== Samples ===== */
const q3 = (
    id: string,
    title: string,
    card: string,
    base: string,
    correct: string[],
    body: string,
    extra = '',
    rp = '<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>',
    lang = 'en'
) => `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="${id}" title="${title}" adaptive="false" time-dependent="false" xml:lang="${lang}">
  <qti-response-declaration identifier="RESPONSE" cardinality="${card}" base-type="${base}">${correct.length ? `
    <qti-correct-response>${correct.map(v => `
      <qti-value>${v}</qti-value>`).join('')}
    </qti-correct-response>
  ` : ''}</qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-outcome-declaration identifier="FEEDBACK" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    ${body}
  </qti-item-body>
  ${rp}${extra}
</qti-assessment-item>`;

const setv = (id: string, b: string, v: number | string) =>
    `<qti-set-outcome-value identifier="${id}"><qti-base-value base-type="${b}">${v}</qti-base-value></qti-set-outcome-value>`;

const RPF = `<qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match><qti-variable identifier="RESPONSE"/><qti-correct identifier="RESPONSE"/></qti-match>
        ${setv('SCORE', 'float', 1)}
        ${setv('FEEDBACK', 'identifier', 'CORRECT')}
      </qti-response-if>
      <qti-response-else>
        ${setv('SCORE', 'float', 0)}
        ${setv('FEEDBACK', 'identifier', 'INCORRECT')}
      </qti-response-else>
    </qti-response-condition>
  </qti-response-processing>`;

const fb = (t: string) =>
    ['CORRECT', 'INCORRECT'].map(i => `
  <qti-modal-feedback outcome-identifier="FEEDBACK" identifier="${i}" show-hide="show"><qti-content-body>${t}</qti-content-body></qti-modal-feedback>`).join('');

const opt = (tag: string, o: Record<string, string>, x = '') =>
    Object.entries(o).map(([k, v]) => `<qti-${tag} identifier="${k}"${x}>${v}</qti-${tag}>`).join('\n        ');

export const QTI_SAMPLES: Record<string, string> = {
    'Drag and drop': q3(
        'drag-drop',
        'Animal habitats',
        'multiple',
        'directedPair',
        ['A1 LAND', 'A2 LAND', 'A3 WATER', 'A4 WATER', 'A5 AIR', 'A6 AIR'],
        `<qti-match-interaction response-identifier="RESPONSE" max-associations="6" shuffle="true">
      <qti-prompt>Drag and drop each animal into its habitat.</qti-prompt>
      <qti-simple-match-set>
        ${opt('simple-associable-choice', { A1: 'Lion', A2: 'Elephant', A3: 'Dolphin', A4: 'Octopus', A5: 'Eagle', A6: 'Butterfly' }, ' match-max="1"')}
      </qti-simple-match-set>
      <qti-simple-match-set>
        ${opt('simple-associable-choice', { LAND: 'Land', WATER: 'Water', AIR: 'Air' }, ' match-max="6"')}
      </qti-simple-match-set>
    </qti-match-interaction>`,
        fb('<p><strong>Lion</strong> and <strong>Elephant</strong> live on land, <strong>Dolphin</strong> and <strong>Octopus</strong> live in water, and <strong>Eagle</strong> and <strong>Butterfly</strong> fly in the air.</p>'),
        RPF
    ),
    'Sort into groups': q3('sort', 'Prefixes', 'multiple', 'directedPair', ['W1 PRE', 'W2 PRE', 'W3 MIS', 'W4 MIS'], `<qti-match-interaction response-identifier="RESPONSE" max-associations="4" shuffle="true">
      <qti-prompt>Sort each word by its prefix.</qti-prompt>
      <qti-simple-match-set>
        ${opt('simple-associable-choice', { W1: 'preview', W2: 'prepay', W3: 'misread', W4: 'misplace' }, ' match-max="1"')}
      </qti-simple-match-set>
      <qti-simple-match-set>
        ${opt('simple-associable-choice', { PRE: 'pre-', MIS: 'mis-' }, ' match-max="4"')}
      </qti-simple-match-set>
    </qti-match-interaction>`, fb('<p><strong>Preview</strong> and <strong>prepay</strong> begin with <strong>pre-</strong>, which means "before."</p><p><strong>Misread</strong> and <strong>misplace</strong> begin with <strong>mis-</strong>, which means "wrongly."</p>'), RPF),
    'Single choice': q3('choice', 'The water cycle', 'single', 'identifier', ['B'], `<p>The Sun warms a lake. Some <span data-ssml='{"sub":{"alias":"H two O"}}'>H<sub>2</sub>O</span> rises into the air as vapour.</p>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-prompt>What is this process called?</qti-prompt>
        ${opt('simple-choice', { A: 'Condensation', B: 'Evaporation', C: 'Precipitation' })}
    </qti-choice-interaction>`),
    'Multiple choice with part marks (QTI 2.1)': `<?xml version="1.0" encoding="UTF-8"?>
<assessmentItem xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="primes" title="Prime numbers" adaptive="false" timeDependent="false" xml:lang="en">
  <responseDeclaration identifier="RESPONSE" cardinality="multiple" baseType="identifier">
    <correctResponse><value>P2</value><value>P7</value></correctResponse>
    <mapping lowerBound="0" upperBound="2" defaultValue="-1"><mapEntry mapKey="P2" mappedValue="1"/><mapEntry mapKey="P7" mappedValue="1"/></mapping>
  </responseDeclaration>
  <outcomeDeclaration identifier="SCORE" cardinality="single" baseType="float"/>
  <itemBody>
    <choiceInteraction responseIdentifier="RESPONSE" shuffle="true" maxChoices="0">
      <prompt>Which of these are prime numbers? Choose all that apply.</prompt>
      <simpleChoice identifier="P2">2</simpleChoice><simpleChoice identifier="P7">7</simpleChoice><simpleChoice identifier="P9">9</simpleChoice><simpleChoice identifier="P15">15</simpleChoice>
    </choiceInteraction>
  </itemBody>
  <responseProcessing template="http://www.imsglobal.org/question/qti_v2p1/rptemplates/map_response"/>
</assessmentItem>`,
    'Fill the gaps': q3('gaps', 'States of matter', 'multiple', 'directedPair', ['S G1', 'L G2'], `<qti-gap-match-interaction response-identifier="RESPONSE" shuffle="true">
      <qti-prompt>Drag a word into each gap.</qti-prompt>
        ${opt('gap-text', { S: 'solid', L: 'liquid', G: 'gas' }, ' match-max="1"')}
      <p>Ice is a <qti-gap identifier="G1"/>. When it melts it becomes a <qti-gap identifier="G2"/>.</p>
    </qti-gap-match-interaction>`),
    'Put in order': q3('order', 'Plant growth', 'ordered', 'identifier', ['A', 'B', 'C'], `<qti-order-interaction response-identifier="RESPONSE" shuffle="true">
      <qti-prompt>Put the stages in order, earliest first.</qti-prompt>
        ${opt('simple-choice', { A: 'The seed takes in water', B: 'A root appears', C: 'Leaves open' })}
    </qti-order-interaction>`),
    'Number entry with maths': q3('area', 'Area of a square', 'single', 'float', ['25'], `<p>The area of a square is <math xmlns="http://www.w3.org/1998/Math/MathML"><mi>A</mi><mo>=</mo><msup><mi>s</mi><mn>2</mn></msup></math>. If each side is 5 <span data-ssml='{"sub":{"alias":"centimetres"}}'>cm</span>, the area is <qti-text-entry-interaction response-identifier="RESPONSE" expected-length="6"/> square <span data-ssml='{"sub":{"alias":"centimetres"}}'>cm</span>.</p>`),
    'Select words in a sentence': q3('hot', 'Verbs', 'single', 'identifier', ['H2'], `<qti-hottext-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-prompt>Select the verb.</qti-prompt>
      <p>The <qti-hottext identifier="H1">river</qti-hottext> <qti-hottext identifier="H2">carries</qti-hottext> fine <qti-hottext identifier="H3">sand</qti-hottext>.</p>
    </qti-hottext-interaction>`),
    'Written answer': q3('essay', 'Short response', 'single', 'string', [], `<qti-extended-text-interaction response-identifier="RESPONSE" expected-lines="6"><qti-prompt>Describe one way to save water at home.</qti-prompt></qti-extended-text-interaction>`, '', ''),
    'Hindi': q3('hindi', 'राजधानी', 'single', 'identifier', ['D'], `<qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-prompt>भारत की राजधानी क्या है?</qti-prompt>
        ${opt('simple-choice', { M: 'मुंबई', D: 'नई दिल्ली', K: 'कोलकाता' })}
    </qti-choice-interaction>`, '', undefined, 'hi-IN'),
};

export function mountQTIRenderer(
    rootEl: HTMLElement,
    options: { initialXml?: string; onRender?: () => void } = {}
): () => void {
    const $ = <T extends Element = HTMLElement>(s: string): T => rootEl.querySelector<T>(s)!;

    let pkg: QtiPackage | null = null;
    let idx = 0;
    let uid = 0;
    let drag: { me: object; s: string; from: string | null } | null = null;
    let toastT: number | undefined;
    let left = 0;
    let clockT: number | undefined;
    let customAudio: { el: Element; audio: HTMLAudioElement } | null = null;
    const speech = new WeakMap<Element, SpeechMeta>();

    function stopCustomAudio() {
        if (customAudio) {
            customAudio.audio.pause();
            customAudio.audio.currentTime = 0;
            customAudio.el.removeAttribute('data-playing');
            customAudio = null;
        }
    }

    function triggerAudio(url: string, el: Element) {
        if (customAudio && customAudio.el === el && !customAudio.audio.paused) {
            stopCustomAudio();
            return;
        }
        stopCustomAudio();
        const a = new Audio(url);
        customAudio = { el, audio: a };
        el.setAttribute('data-playing', 'true');
        a.addEventListener('ended', () => {
            if (customAudio?.audio === a) stopCustomAudio();
        });
        a.play().catch(err => {
            if (customAudio?.audio === a) stopCustomAudio();
            toast('Could not play audio: ' + (err instanceof Error ? err.message : String(err)));
        });
    }

    const cur = () => pkg?.items[idx];

    function toast(m: string) {
        $('#toast').textContent = m;
        window.clearTimeout(toastT);
        toastT = window.setTimeout(() => { $('#toast').textContent = ''; }, 4500);
    }

    function freeURLs() {
        if (pkg) for (const u of pkg.urls.values()) URL.revokeObjectURL(u);
    }

    function assetURL(base: string, href: string | null, it: QtiItem): string | null {
        if (!href) return null;
        href = href.trim();
        if (/^data:(image|audio|video)\//i.test(href) || /^https:\/\//i.test(href)) return href;
        if (/^[a-z][\w+.-]*:|^\/\//i.test(href)) {
            it.warn.add('Blocked link: ' + href.slice(0, 80));
            return null;
        }
        const path = resolvePath(base, href);
        const key = pkg?.files.has(path)
            ? path
            : [...(pkg?.files.keys() || [])].find(k => k.toLowerCase() === path.toLowerCase());
        if (!key || !pkg) {
            it.warn.add('File not found: ' + path);
            return null;
        }
        if (!pkg.urls.has(key)) {
            const ext = key.split('.').pop()?.toLowerCase() || '';
            pkg.urls.set(key, URL.createObjectURL(new Blob([pkg.files.get(key)!.slice()], { type: MIME[ext] || 'application/octet-stream' })));
        }
        return pkg.urls.get(key) || null;
    }

    function buildPackage(files: Map<string, Uint8Array>) {
        const docs = new Map<string, { text: string; doc: Document }>();
        const errs: string[] = [];
        for (const [name, data] of files) {
            if (/\.xml$/i.test(name)) {
                try {
                    const text = decodeBytes(data);
                    docs.set(name, { text, doc: parseXML(text) });
                } catch (e) {
                    errs.push(name + ': ' + (e instanceof Error ? e.message : String(e)));
                }
            }
        }
        const roots = [...docs].map(([path, d]) => ({ path, d, k: kind(d.doc.documentElement) }));
        const items = new Map(roots.filter(r => r.k === 'assessment-item').map(r => [r.path, r.d]));
        if (!items.size) {
            const one = roots.find(r => r.k !== 'manifest');
            if (one && roots.length === 1) items.set(one.path, one.d);
            else throw Error(errs[0] || 'No QTI items were found in this file.');
        }
        const order = new Set<string>();
        for (const r of roots.filter(r => r.k === 'assessment-test')) {
            for (const e of all(r.d.doc, 'assessment-item-ref')) order.add(resolvePath(r.path, at(e, 'href') || ''));
        }
        for (const r of roots.filter(r => r.k === 'manifest')) {
            for (const e of all(r.d.doc, 'resource')) order.add(resolvePath(r.path, at(e, 'href') || ''));
        }
        for (const k of items.keys()) order.add(k);
        const list = [...order].filter(p => items.has(p)).map(p => makeItem(p, items.get(p)!.text, items.get(p)!.doc));
        freeURLs();
        pkg = { files, docs, urls: new Map(), items: list };
        if (errs.length) toast(errs.length + ' XML file(s) could not be read. First: ' + errs[0]);
    }

    /* ===== Spoken alternatives ===== */
    const breakMs = (b?: { time?: string; strength?: string }) => {
        const m = /([\d.]+)\s*(ms|s)/.exec(b?.time || '');
        if (m) return Number(m[1]) * (m[2] === 's' ? 1000 : 1);
        const map: Record<string, number> = { none: 0, weak: 200, medium: 400, strong: 700, 'x-strong': 1000 };
        return map[b?.strength || ''] ?? 400;
    };

    function ssml(o: Record<string, Record<string, string>>, text: string): SpeechMeta {
        if (o.sub?.alias) return { text: o.sub.alias };
        if (/spell|char|digits/.test(o['say-as']?.['interpret-as'] || '')) return { text: [...text.replace(/\s/g, '')].join(' ') };
        return o.break ? { brk: breakMs(o.break) } : {};
    }

    const isSynth = (n: Element) => /\/synthesis/.test(n.namespaceURI || '');
    function readSSML(n: Element): Record<string, Record<string, string>> | null {
        if (isSynth(n)) return { [n.localName]: Object.fromEntries([...n.attributes].map(a => [a.localName, a.value])) };
        try {
            return JSON.parse(n.getAttribute('data-ssml') || 'null') as Record<string, Record<string, string>> | null;
        } catch {
            return null;
        }
    }

    function spokenText(n: Node): string {
        if (n.nodeType === 3 || n.nodeType === 4) return (n as Text).data;
        if (n.nodeType !== 1) return '';
        const el = n as Element;
        const s = readSSML(el);
        const r = s ? ssml(s, el.textContent || '') : {};
        return r.text ?? [...el.childNodes].map(spokenText).join('') + (r.brk ? ', ' : '');
    }

    function catalogs(root: Element, base: string, it: QtiItem): Map<string, SpeechMeta> {
        const m = new Map<string, SpeechMeta>();
        for (const cat of all(root, 'catalog')) {
            for (const card of kids(cat, 'card')) {
                if (at(card, 'support') !== 'spoken') continue;
                const ents = kids(card, 'card-entry');
                const box = ents.find(e => at(e, 'default') === 'true') || ents[0] || card;
                const sp: SpeechMeta = {};
                const f = all(box, 'file-href').find(e => /^audio\//.test(at(e, 'mime-type') || '') || /\.(mp3|wav|ogg|m4a)\s*$/i.test(e.textContent || ''));
                if (f) sp.audio = assetURL(base, f.textContent, it);
                const c = all(box, 'html-content')[0];
                if (c) sp.text = clean(spokenText(c));
                const catId = cat.getAttribute('id');
                if (catId && (sp.audio || sp.text)) m.set(catId, sp);
            }
        }
        return m;
    }

    function mathText(n: Node): string {
        if (n.nodeType === 3) return (n as Text).data.trim();
        if (n.nodeType !== 1) return '';
        const el = n as Element;
        const aria = el.getAttribute('aria-label');
        if (aria) return aria;
        const c = [...el.children];
        const t = c.map(mathText);
        switch (el.localName) {
            case 'mi':
            case 'mn':
            case 'mo': {
                const s = (el.textContent || '').trim();
                return s in OPS ? OPS[s] : s;
            }
            case 'mfrac': return `${t[0]} over ${t[1]}`;
            case 'msup': return t[0] + (t[1] === '2' ? ' squared' : t[1] === '3' ? ' cubed' : ` to the power of ${t[1]}`);
            case 'msub': return `${t[0]} sub ${t[1]}`;
            case 'msqrt': return `the square root of ${t.join(' ')}`;
            case 'mroot': return `the root of index ${t[1]} of ${t[0]}`;
            default: return c.length ? t.join(' ') : (el.textContent || '').trim();
        }
    }

    /* ===== Scoring ===== */
    const EXIT = {};
    const F = (x: number | null, b = 'float'): QtiValue => (x == null || !Number.isFinite(x) ? null : mk('single', b, [x]));
    const Bo = (x: unknown): QtiValue => (x == null ? null : mk('single', 'boolean', [!!x]));
    const truth = (v: QtiValue) => v?.v[0] === true;
    const num = (v: QtiValue) => (v == null ? null : Number(v.v[0]));

    function same(b: string, x: string | number | boolean, y: string | number | boolean): boolean {
        if (b === 'float' || b === 'integer') return Number(x) === Number(y);
        const sx = String(x);
        const sy = String(y);
        if (b === 'pair') return clean(sx).split(' ').sort().join(' ') === clean(sy).split(' ').sort().join(' ');
        return b === 'directedPair' ? clean(sx) === clean(sy) : sx === sy;
    }

    function covers(big: (string | number | boolean)[], small: (string | number | boolean)[], b: string): boolean {
        const r = [...big];
        return small.every(s => {
            const i = r.findIndex(x => same(b, x, s));
            if (i < 0) return false;
            r.splice(i, 1);
            return true;
        });
    }

    function vmatch(a: QtiValue, b: QtiValue): boolean | null {
        if (!a || !b) return null;
        if (a.v.length !== b.v.length) return false;
        return a.c === 'multiple' || b.c === 'multiple' ? covers(a.v, b.v, a.b) : a.v.every((x, i) => same(a.b, x, b.v[i]));
    }

    function mapped(d: Declaration | undefined, val: QtiValue): number {
        if (!d?.mapping) throw Error('This question has no score mapping.');
        if (!val) return 0;
        const m = d.mapping;
        const seen: (string | number | boolean)[] = [];
        let sum = 0;
        for (const x of val.v) {
            if (seen.some(s => same(d.b, s, x))) continue;
            seen.push(x);
            const e = m.entries.find(ent => (ent.cs ? same(d.b, ent.k, x) : ent.k.toLowerCase() === String(x).toLowerCase()));
            sum += e ? e.v : m.def;
        }
        if (m.lo != null) sum = Math.max(m.lo, sum);
        if (m.hi != null) sum = Math.min(m.hi, sum);
        return sum;
    }

    const lookup = (it: QtiItem, S: ItemState, id: string): QtiValue =>
        id === 'numAttempts' ? mk('single', 'integer', [it.attempts]) : id in S.res ? S.res[id] : id in S.out ? S.out[id] : it.tpl[id]?.def ?? null;

    function ev(n: Element | undefined, S: { it: QtiItem; res: Record<string, QtiValue>; out: Record<string, QtiValue> }): QtiValue {
        if (!n) throw Error('A scoring rule is incomplete.');
        const it = S.it;
        const c = [...n.children];
        const id = at(n, 'identifier') || '';
        const k = kind(n);
        const e = (i: number) => ev(c[i], S);
        const args = () => c.map(x => ev(x, S));
        const nums = (f: (a: number[]) => number) => {
            const a = args();
            return a.some(x => !x) ? null : F(f(a.flatMap(x => x!.v.map(Number))));
        };
        const two = <T,>(f: (a: number, b: number) => T): T | null => {
            const a = num(e(0));
            const b = num(e(1));
            return a == null || b == null ? null : f(a, b);
        };
        switch (k) {
            case 'variable': return lookup(it, S, id);
            case 'correct': return it.res[id]?.correct ?? null;
            case 'default': return (it.res[id] || it.out[id] || it.tpl[id])?.def ?? null;
            case 'base-value': {
                const b = at(n, 'base-type') || 'string';
                return mk('single', b, [conv(b, clean(n.textContent || ''))]);
            }
            case 'null': return null;
            case 'is-null': {
                const v = e(0);
                return Bo(!v || (v.b === 'string' && v.v.every(x => x === '')));
            }
            case 'match': return Bo(vmatch(e(0), e(1)));
            case 'and': return Bo(args().every(truth));
            case 'or': return Bo(args().some(truth));
            case 'not': {
                const v = e(0);
                return v ? Bo(!truth(v)) : null;
            }
            case 'any-n': {
                const t = args().filter(truth).length;
                const minVal = +(at(n, 'min') || 0);
                const maxAttr = at(n, 'max');
                const maxVal = maxAttr == null ? Infinity : +maxAttr;
                return Bo(t >= minVal && t <= maxVal);
            }
            case 'map-response': return F(mapped(it.res[id], S.res[id]));
            case 'sum': return nums(a => a.reduce((x, y) => x + y, 0));
            case 'product': return nums(a => a.reduce((x, y) => x * y, 1));
            case 'min': return nums(a => Math.min(...a));
            case 'max': return nums(a => Math.max(...a));
            case 'subtract': return F(two((a, b) => a - b));
            case 'divide': return F(two((a, b) => a / b));
            case 'power': return F(two((a, b) => a ** b));
            case 'integer-divide': return F(two((a, b) => Math.floor(a / b)), 'integer');
            case 'integer-modulus': return F(two((a, b) => a - b * Math.floor(a / b)), 'integer');
            case 'round':
            case 'truncate': {
                const x = num(e(0));
                return x == null ? null : F(k === 'round' ? Math.round(x) : Math.trunc(x), 'integer');
            }
            case 'integer-to-float': return F(num(e(0)));
            case 'gt': return Bo(two((a, b) => a > b));
            case 'gte': return Bo(two((a, b) => a >= b));
            case 'lt': return Bo(two((a, b) => a < b));
            case 'lte': return Bo(two((a, b) => a <= b));
            case 'equal': return Bo(two((a, b) => {
                const mode = at(n, 'tolerance-mode') || 'exact';
                if (mode === 'exact') return a === b;
                const t = (at(n, 'tolerance') || '0').trim().split(/\s+/).map(x => (Number.isNaN(+x) ? (num(lookup(it, S, x)) ?? 0) : +x));
                const t1 = t[1] ?? t[0];
                const p = mode === 'absolute' ? [a - t[0], a + t1] : [a * (1 - t[0] / 100), a * (1 + t1 / 100)];
                const L = Math.min(...p);
                const H = Math.max(...p);
                return (at(n, 'include-lower-bound') === 'false' ? b > L : b >= L) && (at(n, 'include-upper-bound') === 'false' ? b < H : b <= H);
            }));
            case 'equal-rounded': return Bo(two((a, b) => {
                const f = +(at(n, 'figures') || 0);
                const r = (x: number) => (at(n, 'rounding-mode') === 'decimalPlaces' ? x.toFixed(f) : x.toPrecision(f));
                return r(a) === r(b);
            }));
            case 'string-match':
            case 'substring': {
                const a = e(0);
                const b = e(1);
                if (!a || !b) return null;
                const f = (x: NonNullable<QtiValue>) => (at(n, 'case-sensitive') === 'false' ? String(x.v[0]).toLowerCase() : String(x.v[0]));
                return Bo(k === 'substring' ? f(b).includes(f(a)) : at(n, 'substring') === 'true' ? f(a).includes(f(b)) : f(a) === f(b));
            }
            case 'pattern-match': {
                const a = e(0);
                return a ? Bo(new RegExp('^(?:' + (at(n, 'pattern') || '') + ')$', 'u').test(String(a.v[0]))) : null;
            }
            case 'multiple':
            case 'ordered': {
                const a = args().filter((x): x is NonNullable<QtiValue> => Boolean(x));
                return a.length ? mk(k, a[0].b, a.flatMap(x => x.v)) : null;
            }
            case 'member': {
                const a = e(0);
                const b = e(1);
                return a && b ? Bo(b.v.some(x => same(a.b, x, a.v[0]))) : null;
            }
            case 'contains': {
                const a = e(0);
                const b = e(1);
                return a && b ? Bo(covers(a.v, b.v, a.b)) : null;
            }
            case 'container-size': return F(e(0)?.v.length ?? 0, 'integer');
            case 'index': {
                const a = e(0);
                const x = a?.v[+(at(n, 'n') || 1) - 1];
                return x == null ? null : mk('single', a!.b, [x]);
            }
            case 'delete': {
                const a = e(0);
                const b = e(1);
                return a && b ? mk(b.c, b.b, b.v.filter(x => !same(b.b, x, a.v[0]))) : null;
            }
            default: throw Error('Unsupported scoring rule: ' + k);
        }
    }

    function setOut(S: { it: QtiItem; out: Record<string, QtiValue> }, id: string, v: QtiValue) {
        const d = S.it.out[id] || { c: 'single', b: v?.b || 'float' };
        S.out[id] = v ? mk(d.c, d.b, v.v.map(x => conv(d.b, x))) : null;
    }

    function runRules(list: Element[], S: { it: QtiItem; res: Record<string, QtiValue>; out: Record<string, QtiValue> }) {
        for (const n of list) {
            switch (kind(n)) {
                case 'response-condition':
                    for (const br of n.children) {
                        const c = [...br.children];
                        if (kind(br) === 'response-else') {
                            runRules(c, S);
                            break;
                        }
                        if (truth(ev(c[0], S))) {
                            runRules(c.slice(1), S);
                            break;
                        }
                    }
                    break;
                case 'set-outcome-value':
                    setOut(S, at(n, 'identifier') || '', ev(n.children[0], S));
                    break;
                case 'lookup-outcome-value': {
                    const id = at(n, 'identifier') || '';
                    const x = num(ev(n.children[0], S));
                    const el = S.it.out[id]?.el;
                    const tb = el && (kids(el, 'match-table')[0] || kids(el, 'interpolation-table')[0]);
                    if (!tb) throw Error('Lookup table missing for ' + id);
                    const hit = x == null ? null : [...tb.children].find(r => {
                        const s = +(at(r, 'source-value') || 0);
                        return kind(tb) === 'match-table' ? s === x : at(r, 'include-boundary') === 'false' ? x > s : x >= s;
                    });
                    const t = hit ? at(hit, 'target-value') : at(tb, 'default-value');
                    setOut(S, id, t == null ? null : mk('single', 'string', [t]));
                    break;
                }
                case 'response-processing-fragment':
                    runRules([...n.children], S);
                    break;
                case 'exit-response':
                    throw EXIT;
                default:
                    throw Error('Unsupported scoring rule: ' + kind(n));
            }
        }
    }

    function score(it: QtiItem, res: Record<string, QtiValue>, prev: Record<string, QtiValue> | null = null) {
        const S = { it, res, out: prev ? { ...prev } : outDefaults(it) };
        const rp = kids(it.root, 'response-processing')[0];
        if (!rp) return { out: S.out, why: 'This item has no scoring rules.' };
        try {
            let rules = [...rp.children];
            const name = (at(rp, 'template') || at(rp, 'template-location') || '').split('/').pop()!.replace(/\.xml$/i, '');
            if (!rules.length && name) {
                if (name === 'match_correct') setOut(S, 'SCORE', F(vmatch(res.RESPONSE, it.res.RESPONSE?.correct) ? 1 : 0));
                else if (name === 'map_response') setOut(S, 'SCORE', F(mapped(it.res.RESPONSE, res.RESPONSE)));
                else {
                    const f = [...(pkg?.docs || [])].find(([p, d]) => p.split('/').pop()!.replace(/\.xml$/i, '') === name && kind(d.doc.documentElement) === 'response-processing');
                    if (!f) throw Error('Unsupported scoring template: ' + name);
                    rules = [...f[1].doc.documentElement.children];
                }
            }
            runRules(rules, S);
        } catch (e) {
            if (e !== EXIT) {
                const msg = e instanceof Error ? e.message : String(e);
                it.warn.add(msg);
                return { out: S.out, why: 'This item could not be scored. ' + msg };
            }
        }
        return S.out.SCORE ? { out: S.out, score: Number(S.out.SCORE.v[0]) } : { out: S.out, why: 'This item does not set a score.' };
    }

    function maxScore(it: QtiItem): number | null {
        const m = Number(it.out.MAXSCORE?.def?.v[0] ?? it.out.SCORE?.normalMax ?? 0);
        if (m > 0) return m;
        const best: Record<string, QtiValue> = {};
        for (const d of Object.values(it.res)) {
            let v = d.correct;
            if (!v && d.mapping) {
                const e = d.mapping.entries.filter(x => x.v > 0).sort((a, b) => b.v - a.v);
                v = mk(d.c, d.b, (d.c === 'single' ? e.slice(0, 1) : e).map(x => conv(d.b, x.k)));
            }
            best[d.id] = v;
        }
        const keep = new Set(it.warn);
        const s = score(it, best).score;
        it.warn = keep;
        return s != null && s > 0 ? s : null;
    }

    /* ===== Safe rendering ===== */
    function dress<T extends Element>(n: Element, el: T, ctx: RenderCtx): T {
        for (const a of ['dir', 'title', 'colspan', 'rowspan', 'scope', 'width', 'height', 'start', 'role', 'tabindex', 'aria-label']) {
            const v = n.getAttribute(a);
            if (v != null) el.setAttribute(a, v);
        }
        const lang = n.getAttribute('xml:lang') || n.getAttribute('lang');
        if (lang) el.setAttribute('lang', lang);
        if (!ctx.review && n.getAttribute('id')) el.id = 'q-' + n.getAttribute('id');
        for (const a of ['aria-labelledby', 'aria-describedby', 'headers']) {
            const v = n.getAttribute(a);
            if (v) el.setAttribute(a, v.trim().split(/\s+/).map(x => 'q-' + x).join(' '));
        }
        for (const c of (n.getAttribute('class') || '').split(/\s+/)) {
            if (c && !c.startsWith('x-')) el.classList.add(c);
        }
        if (n.getAttribute('style') || n.getAttribute('class')) {
            el.setAttribute('data-styled', 'true');
        }
        const css = n.getAttribute('style');
        if (css && 'style' in el) {
            const t = document.createElement('i').style;
            t.cssText = css;
            for (const p of t) {
                const v = t.getPropertyValue(p);
                if (!UNSAFE_CSS.test(v) && !SAFE_URL.test(v)) {
                    (el as unknown as HTMLElement).style.setProperty(p, v, t.getPropertyPriority(p));
                }
            }
        }
        const audioHref = n.getAttribute('data-qti-audio') || n.getAttribute('data-audio');
        if (audioHref) {
            const audioUrl = assetURL(ctx.base, audioHref, ctx.it);
            if (audioUrl) {
                el.setAttribute('data-qti-audio', audioUrl);
                const playTrigger = (ev: Event) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    triggerAudio(audioUrl, el);
                };
                el.addEventListener('click', playTrigger);
                el.addEventListener('keydown', ev => {
                    const ke = ev as KeyboardEvent;
                    if (ke.key === 'Enter' || ke.key === ' ') playTrigger(ev);
                });
            }
        }
        if (n.getAttribute('aria-hidden') === 'true') el.setAttribute('aria-hidden', 'true');
        const sp: SpeechMeta = {};
        const sup = n.getAttribute('data-qti-suppress-tts');
        if (sup === 'all' || sup === 'computer-read-aloud') sp.skip = true;
        if (sup === 'all' || sup === 'screen-reader') {
            el.setAttribute('aria-hidden', 'true');
            sp.keep = true;
        }
        const ref = n.getAttribute('data-catalog-idref');
        if (ref) Object.assign(sp, ctx.cats.get(ref));
        if (!sp.text && !sp.audio) {
            const s = readSSML(n);
            if (s) Object.assign(sp, ssml(s, n.textContent || ''));
        }
        if (Object.keys(sp).length) speech.set(el, sp);
        return el;
    }

    function renderKids(n: Element, ctx: RenderCtx, skip: string[] = []): DocumentFragment {
        const f = document.createDocumentFragment();
        for (const c of n.childNodes) {
            if (c.nodeType === 1 && skip.includes(kind(c as Element))) continue;
            const r = renderNode(c, ctx);
            if (r) f.append(r);
        }
        return f;
    }

    function cloneMath(n: Element): Element {
        const e = document.createElementNS(MNS, n.localName === 'mfenced' ? 'mrow' : n.localName);
        const mo = (t: string) => {
            const x = document.createElementNS(MNS, 'mo');
            x.textContent = t;
            return x;
        };
        if (n.localName === 'mfenced') {
            e.append(mo(n.getAttribute('open') ?? '('));
            [...n.children].forEach((c, i) => {
                if (i) e.append(mo(','));
                e.append(cloneMath(c));
            });
            e.append(mo(n.getAttribute('close') ?? ')'));
            return e;
        }
        for (const a of ['mathvariant', 'display', 'displaystyle', 'stretchy', 'fence', 'linethickness', 'rowspan', 'columnspan', 'columnalign', 'accent', 'dir', 'aria-label']) {
            const v = n.getAttribute(a);
            if (v != null) e.setAttribute(a, v);
        }
        for (const c of n.childNodes) {
            if (c.nodeType === 3 || c.nodeType === 4) e.append((c as Text).data);
            else if (c.nodeType === 1 && !/^annotation/.test((c as Element).localName)) e.append(cloneMath(c as Element));
        }
        return e;
    }

    const declOf = (it: QtiItem, rid: string): Declaration =>
        it.res[rid] || (it.warn.add('No response declaration for ' + rid), (it.res[rid] = { id: rid, c: 'single', b: 'string', def: null, correct: null }));
    const valueOf = (ctx: RenderCtx, rid: string) => (ctx.review ? declOf(ctx.it, rid).correct : ctx.it.st.res[rid]);
    const locked = (ctx: RenderCtx) => ctx.review || !!ctx.it.result;

    function setRes(ctx: RenderCtx, rid: string, v: QtiValue) {
        if (locked(ctx)) return;
        ctx.it.st.res[rid] = v;
        debug();
    }

    function good(ctx: RenderCtx, rid: string, x: string | number | boolean): boolean | null {
        if (ctx.review || !ctx.it.result) return null;
        const d = declOf(ctx.it, rid);
        if (d.correct) return d.correct.v.some(y => same(d.b, x, y));
        return d.mapping ? d.mapping.entries.some(e => e.v > 0 && same(d.b, x, e.k)) : null;
    }

    function stamp(el: HTMLElement, ok: boolean | null, inside = true): HTMLElement {
        if (ok == null) return el;
        el.classList.add(ok ? 'x-good' : 'x-wrong');
        const t = h('span', { class: 'x-tick x-notts' + (ok ? '' : ' x-no'), role: 'img', 'aria-label': ok ? 'Correct' : 'Incorrect' }, ok ? '✓' : '✗');
        if (inside) {
            el.append(t);
            return el;
        }
        return h('span', {}, el, t);
    }

    function shuffled(it: QtiItem, rid: string, list: Element[], on: boolean): Element[] {
        if (!on) return list;
        const id = (e: Element) => at(e, 'identifier') || '';
        if (!it.order[rid]) {
            const free = list.filter(e => at(e, 'fixed') !== 'true');
            for (let i = free.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [free[i], free[j]] = [free[j], free[i]];
            }
            it.order[rid] = list.map(e => id(at(e, 'fixed') === 'true' ? e : free.shift()!));
        }
        return it.order[rid].map(s => list.find(e => id(e) === s)!).filter(Boolean);
    }

    const plain = (n: Element) =>
        clean([...n.childNodes].filter(x => x.nodeType !== 1 || !kind(x as Element).startsWith('feedback')).map(x => x.textContent || '').join(''));

    function frame(n: Element, ctx: RenderCtx) {
        const box = dress(n, h('div'), ctx);
        const pn = kids(n, 'prompt')[0];
        if (pn && !ctx.review) {
            const p = renderNode(pn, ctx) as HTMLElement | null;
            if (p) {
                box.append(p);
                box.setAttribute('aria-labelledby', p.id);
            }
        }
        return box;
    }

    function tiles(
        ctx: RenderCtx,
        rid: string,
        srcs: Map<string, { node: Element; max: number }>,
        zones: Map<string, { el: HTMLElement; max: number }>,
        tray: HTMLElement,
        maxAll = 0
    ) {
        const it = ctx.it;
        const d = declOf(it, rid);
        const lock = locked(ctx);
        const me = {};
        const pairs = (valueOf(ctx, rid)?.v || []).map(p => clean(String(p)).split(' '));
        let sel: { s: string; from: string | null } | null = null;
        const count = (z: string) => pairs.filter(p => p[1] === z).length;
        const focusTile = (s: string, z: string | null) =>
            (z ? zones.get(z)!.el : tray).querySelector<HTMLElement>(`[data-s="${CSS.escape(s)}"]`)?.focus();

        function move(s: string, from: string | null, to: string | null) {
            sel = null;
            if (from !== to) {
                const z = to ? zones.get(to) : null;
                const old = from ? pairs.findIndex(p => p[0] === s && p[1] === from) : -1;
                if (to && pairs.some(p => p[0] === s && p[1] === to)) toast('That tile is already there.');
                else if (to && z && z.max > 1 && count(to) >= z.max) toast(`Only ${z.max} tiles fit here.`);
                else if (to && !from && maxAll > 0 && pairs.length >= maxAll && !(z && z.max === 1 && count(to))) toast(`You can place up to ${maxAll} tiles.`);
                else {
                    if (old >= 0) pairs.splice(old, 1);
                    if (to && z) {
                        if (z.max === 1) {
                            const i = pairs.findIndex(p => p[1] === to);
                            if (i >= 0) pairs.splice(i, 1);
                        }
                        pairs.push([s, to]);
                    }
                    setRes(ctx, rid, mk(d.c, d.b, pairs.map(p => p.join(' '))));
                }
            }
            paint();
            focusTile(s, to);
        }

        function tile(s: string, from: string | null) {
            const srcNode = srcs.get(s)!.node;
            const e = dress(srcNode, h('span', {
                role: 'button',
                tabindex: lock ? null : '0',
                'aria-disabled': lock ? 'true' : null,
                'aria-pressed': lock ? null : String(sel?.s === s && sel?.from === from),
                'data-s': s,
            }), ctx);
            e.classList.add('x-tile');
            e.append(renderKids(srcNode, ctx));
            if (from) stamp(e, good(ctx, rid, s + ' ' + from));
            if (!lock) {
                const pick = (ev: Event) => {
                    ev.stopPropagation();
                    sel = sel?.s === s && sel?.from === from ? null : { s, from };
                    paint();
                    focusTile(s, from);
                };
                e.addEventListener('click', pick);
                e.addEventListener('keydown', ev => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                        ev.preventDefault();
                        pick(ev);
                    }
                });
                e.draggable = true;
                e.addEventListener('dragstart', ev => {
                    drag = { me, s, from };
                    ev.dataTransfer?.setData('text/plain', s);
                    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
                });
                e.addEventListener('dragend', () => { drag = null; });
            }
            return e;
        }

        const place = (to: string | null, label: string) =>
            h('button', {
                class: 'x-place x-notts',
                type: 'button',
                onclick(ev: Event) {
                    ev.stopPropagation();
                    if (sel) move(sel.s, sel.from, to);
                },
            }, label);

        function paint() {
            tray.replaceChildren();
            for (const [s, o] of srcs) {
                const used = pairs.filter(p => p[0] === s).length;
                if (!o.max || used < o.max) tray.append(tile(s, null));
            }
            if (sel?.from) tray.append(place(null, 'Return here'));
            if (!tray.childNodes.length) tray.append(h('span', { class: 'x-small x-notts' }, 'All tiles placed'));
            for (const [z, o] of zones) {
                o.el.replaceChildren(...pairs.filter(p => p[1] === z && srcs.has(p[0])).map(p => tile(p[0], z)));
                if (sel && sel.from !== z && (o.max < 2 || count(z) < o.max)) o.el.append(place(z, 'Place here'));
            }
        }

        if (!lock) {
            for (const [z, el] of [[null, tray], ...[...zones].map(([zk, o]) => [zk, o.el] as const)] as [string | null, HTMLElement][]) {
                el.addEventListener('dragover', e => {
                    if (drag?.me === me) {
                        e.preventDefault();
                        el.classList.add('x-over2');
                    }
                });
                el.addEventListener('dragleave', () => el.classList.remove('x-over2'));
                el.addEventListener('drop', e => {
                    el.classList.remove('x-over2');
                    if (drag?.me === me) {
                        e.preventDefault();
                        e.stopPropagation();
                        move(drag.s, drag.from, z);
                    }
                });
                el.addEventListener('click', () => {
                    if (sel) move(sel.s, sel.from, z);
                });
            }
        }
        paint();
    }

    function media(tag: 'audio' | 'video', n: Element, ctx: RenderCtx) {
        const e = h(tag, { controls: true, preload: 'metadata' });
        const src = n.getAttribute('src') || n.getAttribute('data');
        const u = src && assetURL(ctx.base, src, ctx.it);
        if (u) e.src = u;
        for (const c of kids(n)) {
            if (['source', 'track'].includes(kind(c))) {
                const s = assetURL(ctx.base, c.getAttribute('src'), ctx.it);
                if (s) {
                    e.append(h(kind(c) as 'source' | 'track', {
                        src: s,
                        type: c.getAttribute('type'),
                        kind: c.getAttribute('kind'),
                        srclang: c.getAttribute('srclang'),
                        label: c.getAttribute('label'),
                    }));
                }
            }
        }
        return dress(n, e, ctx);
    }

    const showsFb = (n: Element, it: QtiItem) => {
        const hit = !!it.st.out[at(n, 'outcome-identifier') || '']?.v.map(String).includes(at(n, 'identifier') || '');
        return at(n, 'show-hide') === 'hide' ? !hit : hit;
    };

    const feedback = (tag: 'span' | 'div') => (n: Element, ctx: RenderCtx) => {
        if (ctx.review || !showsFb(n, ctx.it)) return null;
        const e = dress(n, h(tag), ctx);
        const r = ctx.it.result;
        if (tag === 'div' && r) {
            e.classList.add('x-fbcard', r.correct ? 'x-fb-ok' : r.correct === false ? (Number(r.score) > 0 ? 'x-fb-part' : 'x-fb-no') : 'x-fb-info');
        }
        e.append(renderKids(n, ctx));
        return e;
    };

    const R: Record<string, (n: Element, ctx: RenderCtx) => Node | null> = {
        prompt(n, ctx) {
            const e = dress(n, h('div'), ctx);
            e.classList.add('x-prompt');
            if (!e.id) e.id = 'x-p' + (++uid);
            e.append(renderKids(n, ctx));
            return e;
        },
        img(n, ctx) {
            const u = assetURL(ctx.base, n.getAttribute('src'), ctx.it);
            const alt = n.getAttribute('alt');
            if (alt == null) ctx.it.warn.add('Image without alt text: ' + (n.getAttribute('src') || '').slice(0, 80));
            return dress(n, u ? h('img', { src: u, alt: alt || '' }) : h('em', {}, `[Missing image${alt ? ': ' + alt : ''}]`), ctx);
        },
        audio: (n, ctx) => media('audio', n, ctx),
        video: (n, ctx) => media('video', n, ctx),
        object(n, ctx) {
            const type = n.getAttribute('type') || '';
            if (/^(audio|video)\//.test(type)) return media(type.split('/')[0] as 'audio' | 'video', n, ctx);
            const dataAttr = n.getAttribute('data') || '';
            const u = (/^image\//.test(type) || /\.(png|jpe?g|gif|svg|webp)$/i.test(dataAttr) || /^data:image\//i.test(dataAttr)) && assetURL(ctx.base, dataAttr, ctx.it);
            if (u) {
                const img = h('img', { src: u, alt: clean(n.textContent || '') });
                for (const a of ['width', 'height']) {
                    const v = n.getAttribute(a);
                    if (v != null) img.setAttribute(a, v);
                }
                return dress(n, img, ctx);
            }
            ctx.it.warn.add('Embedded object not shown: ' + type);
            const e = h('div');
            e.append(renderKids(n, ctx));
            return e;
        },
        a(n, ctx) {
            const u = n.getAttribute('href') || '';
            const e = dress(n, /^https?:\/\//i.test(u) ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }) : h('span'), ctx);
            e.append(renderKids(n, ctx));
            return e;
        },
        'rubric-block'(n, ctx) {
            const v = at(n, 'view');
            if (v && !/\bcandidate\b/.test(v)) return null;
            const e = dress(n, h('div'), ctx);
            e.append(renderKids(n, ctx));
            return e;
        },
        'printed-variable': (n, ctx) =>
            dress(n, h('span', {}, lookup(ctx.it, ctx.it.st, at(n, 'identifier') || '')?.v.join(', ') ?? ''), ctx),
        'feedback-inline': feedback('span'),
        'feedback-block': feedback('div'),
        'modal-feedback': feedback('div'),
        'choice-interaction'(n, ctx) {
            const it = ctx.it;
            const rid = at(n, 'response-identifier') || '';
            const d = declOf(it, rid);
            const multi = d.c !== 'single';
            const cls = n.getAttribute('class') || '';
            const max = Number(at(n, 'max-choices') ?? (multi ? 0 : 1));
            const min = Number(at(n, 'min-choices') || 0);
            const box = frame(n, ctx);
            const name = 'x-r' + (++uid);
            box.setAttribute('role', multi ? 'group' : 'radiogroup');
            const list = h('div', { class: 'x-choices' + (/orientation-horizontal/.test(cls) || at(n, 'orientation') === 'horizontal' ? ' x-row' : '') });
            shuffled(it, rid, kids(n, 'simple-choice'), at(n, 'shuffle') === 'true').forEach((c, i) => {
                const id = at(c, 'identifier') || '';
                const mark = /qti-labels-none/.test(cls) ? '' : /labels-decimal/.test(cls) ? String(i + 1) : String.fromCharCode((/labels-lower-alpha/.test(cls) ? 97 : 65) + i);
                const on = !!valueOf(ctx, rid)?.v.includes(id);
                const input = h('input', {
                    type: multi ? 'checkbox' : 'radio',
                    name,
                    value: id,
                    checked: on,
                    disabled: locked(ctx),
                    onchange() {
                        const a = [...list.querySelectorAll<HTMLInputElement>('input')].filter(x => x.name === name && x.checked);
                        if (multi && max > 0 && a.length > max) {
                            input.checked = false;
                            return toast(`You can choose up to ${max}.`);
                        }
                        setRes(ctx, rid, mk(d.c, d.b, a.map(x => x.value)));
                    },
                });
                const text = h('div');
                text.append(renderKids(c, ctx));
                const lab = dress(c, h('label'), ctx);
                lab.classList.add('x-choice');
                lab.dataset.mark = mark;
                lab.append(input, h('span', { class: 'x-letter', 'aria-hidden': 'true' }, mark), text);
                if (on) stamp(lab, good(ctx, rid, id));
                it.labels[rid + '|' + id] = plain(c);
                list.append(lab);
            });
            if (min > 0 && !ctx.review) it.checks.push(() => ((it.st.res[rid]?.v.length || 0) < min ? `Choose at least ${min}.` : null));
            box.append(list);
            return box;
        },
        'inline-choice-interaction'(n, ctx) {
            const it = ctx.it;
            const rid = at(n, 'response-identifier') || '';
            const d = declOf(it, rid);
            const s = h(
                'select',
                {
                    'aria-label': at(n, 'aria-label') || 'Choose an answer',
                    disabled: locked(ctx),
                    onchange() {
                        setRes(ctx, rid, s.value ? mk(d.c, d.b, [s.value]) : null);
                    },
                },
                h('option', { value: '' }, n.getAttribute('data-prompt') || 'Choose…')
            );
            for (const c of shuffled(it, rid, kids(n, 'inline-choice'), at(n, 'shuffle') === 'true')) {
                const id = at(c, 'identifier') || '';
                const t = clean(c.textContent || '');
                it.labels[rid + '|' + id] = t;
                s.append(h('option', { value: id }, t));
            }
            const v = valueOf(ctx, rid)?.v[0];
            s.value = v != null ? String(v) : '';
            dress(n, s, ctx);
            return v == null ? s : stamp(s, good(ctx, rid, v), false);
        },
        'text-entry-interaction'(n, ctx) {
            const it = ctx.it;
            const rid = at(n, 'response-identifier') || '';
            const d = declOf(it, rid);
            const isNum = d.b === 'integer' || d.b === 'float';
            const mask = at(n, 'pattern-mask');
            let re: RegExp | null = null;
            let problem: string | null = null;
            if (mask) {
                try { re = new RegExp('^(?:' + mask + ')$', 'u'); } catch { it.warn.add('Invalid pattern: ' + mask); }
            }
            const width = Number(/qti-input-width-(\d+)/.exec(n.getAttribute('class') || '')?.[1] || at(n, 'expected-length') || 12);
            const v0 = valueOf(ctx, rid)?.v[0];
            const e = h('input', {
                type: 'text',
                'aria-label': 'Type your answer',
                autocomplete: 'off',
                spellcheck: 'false',
                inputmode: isNum ? 'decimal' : null,
                placeholder: at(n, 'placeholder-text'),
                disabled: locked(ctx),
                oninput() {
                    const t = e.value.trim();
                    problem = null;
                    let v: string | number | boolean | null = t ? conv(d.b, t) : null;
                    if (t && isNum && (!Number.isFinite(v) || (d.b === 'integer' && !Number.isInteger(v)))) {
                        problem = d.b === 'integer' ? 'Enter a whole number.' : 'Enter a number.';
                        v = null;
                    } else if (t && re && !re.test(t)) {
                        problem = n.getAttribute('data-patternmask-message') || 'This answer is not in the expected format.';
                    }
                    e.setAttribute('aria-invalid', String(!!problem));
                    setRes(ctx, rid, v === null ? null : mk(d.c, d.b, [v]));
                },
            });
            dress(n, e, ctx);
            e.style.width = `calc(${Math.min(Math.max(width || 12, 3), 40)}ch + 2rem)`;
            e.value = v0 != null ? String(v0) : '';
            if (!ctx.review) it.checks.push(() => problem);
            return v0 == null ? e : stamp(e, good(ctx, rid, v0), false);
        },
        'extended-text-interaction'(n, ctx) {
            const rid = at(n, 'response-identifier') || '';
            const d = declOf(ctx.it, rid);
            const box = frame(n, ctx);
            const count = h('div', { class: 'x-small x-notts' });
            const show = () => {
                const w = ta.value.trim();
                count.textContent = (w ? w.split(/\s+/).length : 0) + ' words';
            };
            const ta = h('textarea', {
                rows: Math.min(+(at(n, 'expected-lines') || 7), 30),
                'aria-label': 'Type your answer',
                'aria-labelledby': box.getAttribute('aria-labelledby'),
                placeholder: at(n, 'placeholder-text'),
                disabled: locked(ctx),
                oninput() {
                    show();
                    setRes(ctx, rid, ta.value.trim() ? mk(d.c, d.b, [ta.value]) : null);
                },
            });
            ta.value = String(valueOf(ctx, rid)?.v[0] ?? '');
            show();
            box.append(ta, count);
            return box;
        },
        'match-interaction'(n, ctx) {
            const it = ctx.it;
            const rid = at(n, 'response-identifier') || '';
            const d = declOf(it, rid);
            const box = frame(n, ctx);
            const shuf = at(n, 'shuffle') === 'true';
            const sets = kids(n, 'simple-match-set').map((s, i) => shuffled(it, rid + '#' + i, kids(s, 'simple-associable-choice'), shuf));
            const mx = (e: Element) => Number(at(e, 'match-max') ?? 1);
            const id = (e: Element) => at(e, 'identifier') || '';
            const maxAll = Number(at(n, 'max-associations') ?? 0);
            if (sets.length !== 2) {
                it.warn.add('match-interaction needs two match sets.');
                return box;
            }
            const [src, tgt] = sets;
            const cell = (tag: 'th' | 'td', e: Element) => {
                const c = dress(e, h(tag), ctx);
                c.append(renderKids(e, ctx));
                return c;
            };
            if (/qti-match-tabular/.test(n.getAttribute('class') || '') || src.some(e => mx(e) !== 1)) {
                const val = () => [...tb.querySelectorAll<HTMLInputElement>('input:checked')].map(x => x.value);
                const now = (valueOf(ctx, rid)?.v || []).map(x => clean(String(x)));
                const uidn = ++uid;
                const tb = h(
                    'table',
                    {},
                    h('tr', {}, h('td'), ...tgt.map(t => cell('th', t))),
                    ...src.map((s, i) =>
                        h(
                            'tr',
                            {},
                            cell('th', s),
                            ...tgt.map(t => {
                                const v = id(s) + ' ' + id(t);
                                const inp = h('input', {
                                    type: mx(s) === 1 ? 'radio' : 'checkbox',
                                    name: `x-m${uidn}-${i}`,
                                    value: v,
                                    checked: now.includes(v),
                                    disabled: locked(ctx),
                                    'aria-label': plain(s) + ', ' + plain(t),
                                    onchange() {
                                        const a = val();
                                        const row = a.filter(x => x.startsWith(id(s) + ' ')).length;
                                        const col = a.filter(x => x.endsWith(' ' + id(t))).length;
                                        if ((mx(s) > 1 && row > mx(s)) || (mx(t) > 0 && col > mx(t)) || (maxAll > 0 && a.length > maxAll)) {
                                            inp.checked = false;
                                            toast('That is more matches than this question allows.');
                                        }
                                        setRes(ctx, rid, mk(d.c, d.b, val()));
                                    },
                                });
                                const td = h('td', {}, inp);
                                if (now.includes(v)) stamp(td, good(ctx, rid, v));
                                return td;
                            })
                        )
                    )
                );
                box.append(tb);
                return box;
            }
            const tray = h('div', { class: 'x-tray' });
            const zones = new Map(tgt.map(t => [id(t), { el: dress(t, h('td'), ctx), max: mx(t) }]));
            box.append(tray, h('table', { class: 'x-sort' }, h('tr', {}, ...tgt.map(t => cell('th', t))), h('tr', {}, ...[...zones.values()].map(z => z.el))));
            tiles(ctx, rid, new Map(src.map(s => [id(s), { node: s, max: 1 }])), zones, tray, maxAll);
            return box;
        },
        'gap-match-interaction'(n, ctx) {
            const it = ctx.it;
            const rid = at(n, 'response-identifier') || '';
            const box = frame(n, ctx);
            const tray = h('div', { class: 'x-tray' });
            const c2: RenderCtx = { ...ctx, gaps: new Map() };
            const src = shuffled(it, rid, kids(n).filter(e => ['gap-text', 'gap-img'].includes(kind(e))), at(n, 'shuffle') === 'true');
            const maxAll = Number(at(n, 'max-associations') ?? 0);
            box.append(tray, renderKids(n, c2, ['prompt', 'gap-text', 'gap-img']));
            tiles(ctx, rid, new Map(src.map(s => [at(s, 'identifier') || '', { node: s, max: Number(at(s, 'match-max') ?? 1) }])), c2.gaps!, tray, maxAll);
            return box;
        },
        gap(n, ctx) {
            const e = dress(n, h('span'), ctx);
            e.classList.add('x-gap');
            ctx.gaps?.set(at(n, 'identifier') || '', { el: e, max: 1 });
            return e;
        },
        'hotspot-interaction'(n, ctx) {
            const it = ctx.it;
            const rid = at(n, 'response-identifier') || '';
            const d = declOf(it, rid);
            const multi = d.c !== 'single';
            const max = Number(at(n, 'max-choices') ?? (multi ? 0 : 1));
            const min = Number(at(n, 'min-choices') || 0);
            const box = frame(n, ctx);
            const stage = h('div', { class: 'x-stage' });
            const bgNode = kids(n).find(c => ['img', 'object', 'svg'].includes(kind(c)) || c.localName === 'svg');
            const bgEl = bgNode ? (renderNode(bgNode, ctx) as HTMLElement | null) : null;
            if (bgEl) stage.append(bgEl);

            const svg = document.createElementNS(SNS, 'svg');
            svg.setAttribute('class', 'x-hotspot-overlay');
            svg.setAttribute('preserveAspectRatio', 'none');
            svg.setAttribute('role', multi ? 'group' : 'radiogroup');
            if (box.getAttribute('aria-labelledby')) svg.setAttribute('aria-labelledby', box.getAttribute('aria-labelledby')!);

            const choices = kids(n, 'hotspot-choice');
            const shapeEls: SVGElement[] = [];
            const selected = new Set((valueOf(ctx, rid)?.v || []).map(String));
            const lock = locked(ctx);

            const resolveDims = (): [number, number] => {
                const attrW = parseFloat(bgNode?.getAttribute('width') || '');
                const attrH = parseFloat(bgNode?.getAttribute('height') || '');
                if (attrW > 0 && attrH > 0) return [attrW, attrH];
                const imgEl = stage.querySelector<HTMLImageElement>('img');
                if (imgEl && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
                    return [attrW > 0 ? attrW : imgEl.naturalWidth, attrH > 0 ? attrH : imgEl.naturalHeight];
                }
                const svgBg = bgNode?.localName === 'svg' ? bgNode : null;
                const vb = svgBg?.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
                if (vb && vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
                    return [attrW > 0 ? attrW : vb[2], attrH > 0 ? attrH : vb[3]];
                }
                const src = imgEl?.getAttribute('src') || '';
                if (src.startsWith('data:image/svg+xml')) {
                    try {
                        const rawSvg = src.includes(';base64,')
                            ? atob(src.split(';base64,')[1])
                            : decodeURIComponent(src.split(',')[1] || '');
                        const vbM = /viewBox=["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(rawSvg);
                        if (vbM) return [attrW > 0 ? attrW : Number(vbM[1]), attrH > 0 ? attrH : Number(vbM[2])];
                    } catch { /* ignore */ }
                }
                return [attrW > 0 ? attrW : stage.clientWidth || 600, attrH > 0 ? attrH : stage.clientHeight || 400];
            };

            const syncViewBox = () => {
                const [w, hPx] = resolveDims();
                svg.setAttribute('viewBox', `0 0 ${w} ${hPx}`);
            };

            choices.forEach(hc => {
                const id = at(hc, 'identifier') || '';
                const shape = (at(hc, 'shape') || 'rect').toLowerCase();
                const nums = (at(hc, 'coords') || '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
                let shapeEl: SVGElement;

                if (shape === 'circle' && nums.length >= 3) {
                    shapeEl = document.createElementNS(SNS, 'circle');
                    shapeEl.setAttribute('cx', String(nums[0]));
                    shapeEl.setAttribute('cy', String(nums[1]));
                    shapeEl.setAttribute('r', String(Math.max(0, nums[2])));
                } else if (shape === 'ellipse' && nums.length >= 4) {
                    shapeEl = document.createElementNS(SNS, 'ellipse');
                    shapeEl.setAttribute('cx', String(nums[0]));
                    shapeEl.setAttribute('cy', String(nums[1]));
                    shapeEl.setAttribute('rx', String(Math.max(0, nums[2])));
                    shapeEl.setAttribute('ry', String(Math.max(0, nums[3])));
                } else if (shape === 'poly' && nums.length >= 6) {
                    shapeEl = document.createElementNS(SNS, 'polygon');
                    const pts: string[] = [];
                    for (let i = 0; i + 1 < nums.length; i += 2) {
                        pts.push(`${nums[i]},${nums[i + 1]}`);
                    }
                    shapeEl.setAttribute('points', pts.join(' '));
                } else {
                    shapeEl = document.createElementNS(SNS, 'rect');
                    const [x1 = 0, y1 = 0, x2 = 40, y2 = 40] = nums;
                    shapeEl.setAttribute('x', String(Math.min(x1, x2)));
                    shapeEl.setAttribute('y', String(Math.min(y1, y2)));
                    shapeEl.setAttribute('width', String(Math.abs(x2 - x1)));
                    shapeEl.setAttribute('height', String(Math.abs(y2 - y1)));
                }

                const on = selected.has(id);
                const label = at(hc, 'hotspot-label') || at(hc, 'aria-label') || id;
                dress(hc, shapeEl, ctx);
                shapeEl.classList.add('x-hotspot-shape');
                shapeEl.setAttribute('role', 'button');
                shapeEl.setAttribute('aria-pressed', String(on));
                shapeEl.setAttribute('aria-label', label);
                if (!lock) {
                    shapeEl.setAttribute('tabindex', '0');
                } else {
                    shapeEl.setAttribute('aria-disabled', 'true');
                }

                if (on && !ctx.review && it.result) {
                    const ok = good(ctx, rid, id);
                    if (ok === true) shapeEl.classList.add('x-good');
                    else if (ok === false) shapeEl.classList.add('x-wrong');
                }

                if (!lock) {
                    const toggle = (ev: Event) => {
                        ev.preventDefault();
                        ev.stopPropagation();
                        if (selected.has(id)) {
                            selected.delete(id);
                        } else {
                            if (!multi || max === 1) {
                                selected.clear();
                                shapeEls.forEach(el => el.setAttribute('aria-pressed', 'false'));
                            } else if (max > 0 && selected.size >= max) {
                                return toast(`You can choose up to ${max}.`);
                            }
                            selected.add(id);
                        }
                        shapeEl.setAttribute('aria-pressed', String(selected.has(id)));
                        setRes(ctx, rid, mk(d.c, d.b, [...selected]));
                    };
                    shapeEl.addEventListener('click', toggle);
                    shapeEl.addEventListener('keydown', ev => {
                        const ke = ev as KeyboardEvent;
                        if (ke.key === 'Enter' || ke.key === ' ') toggle(ev);
                    });
                }

                it.labels[rid + '|' + id] = label;
                shapeEls.push(shapeEl);
                svg.append(shapeEl);
            });

            syncViewBox();
            stage.querySelector('img')?.addEventListener('load', syncViewBox);
            stage.append(svg);
            if (min > 0 && !ctx.review) it.checks.push(() => ((it.st.res[rid]?.v.length || 0) < min ? `Choose at least ${min}.` : null));
            box.append(stage);
            return box;
        },
        'graphic-gap-match-interaction'(n, ctx) {
            const it = ctx.it;
            const rid = at(n, 'response-identifier') || '';
            const box = frame(n, ctx);
            const tray = h('div', { class: 'x-tray' });
            const stage = h('div', { class: 'x-stage' });
            const bgNode = kids(n).find(c => ['img', 'object'].includes(kind(c)));
            const bgEl = bgNode ? (renderNode(bgNode, ctx) as HTMLElement | null) : null;
            if (bgEl) stage.append(bgEl);

            const src = shuffled(it, rid, kids(n).filter(e => ['gap-text', 'gap-img'].includes(kind(e))), at(n, 'shuffle') === 'true');
            const hotspots = kids(n, 'associable-hotspot');
            const zones = new Map<string, { el: HTMLElement; max: number }>();

            const positionAll = () => {
                const imgEl = stage.querySelector<HTMLImageElement>('img');
                const w = Number(bgNode?.getAttribute('width')) || imgEl?.naturalWidth || stage.clientWidth || 600;
                const hPx = Number(bgNode?.getAttribute('height')) || imgEl?.naturalHeight || stage.clientHeight || 400;
                hotspots.forEach(hs => {
                    const id = at(hs, 'identifier') || '';
                    const zEl = zones.get(id)?.el;
                    if (!zEl) return;
                    const shape = (at(hs, 'shape') || 'rect').toLowerCase();
                    const nums = (at(hs, 'coords') || '0,0,60,40').split(/[\s,]+/).map(Number);
                    let x1 = 0; let y1 = 0; let x2 = 60; let y2 = 40;
                    if (shape === 'circle' && nums.length >= 3) {
                        x1 = nums[0] - nums[2]; y1 = nums[1] - nums[2];
                        x2 = nums[0] + nums[2]; y2 = nums[1] + nums[2];
                    } else if (shape === 'poly' && nums.length >= 4) {
                        const xs = nums.filter((_, i) => i % 2 === 0);
                        const ys = nums.filter((_, i) => i % 2 === 1);
                        x1 = Math.min(...xs); x2 = Math.max(...xs);
                        y1 = Math.min(...ys); y2 = Math.max(...ys);
                    } else if (nums.length >= 4) {
                        [x1, y1, x2, y2] = nums;
                    }
                    zEl.style.left = `${(x1 / w) * 100}%`;
                    zEl.style.top = `${(y1 / hPx) * 100}%`;
                    zEl.style.width = `${(Math.max(1, x2 - x1) / w) * 100}%`;
                    zEl.style.height = `${(Math.max(1, y2 - y1) / hPx) * 100}%`;
                });
            };

            hotspots.forEach(hs => {
                const id = at(hs, 'identifier') || '';
                const zEl = dress(hs, h('div'), ctx);
                zEl.classList.add('x-dropzone');
                zones.set(id, { el: zEl, max: Number(at(hs, 'match-max') ?? 1) });
                stage.append(zEl);
            });

            positionAll();
            stage.querySelector('img')?.addEventListener('load', positionAll);
            const maxAll = Number(at(n, 'max-associations') ?? 0);
            box.append(tray, stage);
            tiles(ctx, rid, new Map(src.map(s => [at(s, 'identifier') || '', { node: s, max: Number(at(s, 'match-max') ?? 1) }])), zones, tray, maxAll);
            return box;
        },
        'order-interaction'(n, ctx) {
            const it = ctx.it;
            const rid = at(n, 'response-identifier') || '';
            const d = declOf(it, rid);
            const box = frame(n, ctx);
            const list = h('ol', { class: 'x-order' });
            const nodes = kids(n, 'simple-choice');
            const ids = [...((valueOf(ctx, rid)?.v || shuffled(it, rid, nodes, at(n, 'shuffle') === 'true').map(e => at(e, 'identifier') || '')).map(String))];
            if (at(n, 'max-choices')) it.warn.add('Ordering only some of the choices is not supported; all are ordered.');
            const go = (i: number, j: number, btn: number) => {
                if (j < 0 || j >= ids.length) return;
                const [x] = ids.splice(i, 1);
                ids.splice(j, 0, x);
                setRes(ctx, rid, mk(d.c, d.b, ids));
                paint();
                const b = list.children[j].querySelectorAll<HTMLButtonElement>('.x-mv');
                (b[btn].disabled ? b[1 - btn] : b[btn]).focus();
            };
            const paint = () =>
                list.replaceChildren(
                    ...ids.map((x, i) => {
                        const node = nodes.find(e => at(e, 'identifier') === x);
                        const li = h('li');
                        const t = h('div');
                        if (!node) return li;
                        t.append(renderKids(node, ctx));
                        li.append(h('strong', { class: 'x-notts' }, String(i + 1)), t);
                        const nm = plain(node);
                        if (!locked(ctx)) {
                            li.append(
                                h('button', { class: 'x-mv', type: 'button', 'aria-label': `Move ${nm} up`, disabled: i === 0, onclick: () => go(i, i - 1, 0) }, '↑'),
                                h('button', { class: 'x-mv', type: 'button', 'aria-label': `Move ${nm} down`, disabled: i === ids.length - 1, onclick: () => go(i, i + 1, 1) }, '↓')
                            );
                        } else if (!ctx.review && d.correct) {
                            stamp(li, d.correct.v[i] === x);
                        }
                        return li;
                    })
                );
            if (!ctx.review) it.pre.push(() => { if (!it.st.res[rid]) it.st.res[rid] = mk(d.c, d.b, [...ids]); });
            paint();
            box.append(list);
            return box;
        },
        'hottext-interaction'(n, ctx) {
            const rid = at(n, 'response-identifier') || '';
            const box = frame(n, ctx);
            const d = declOf(ctx.it, rid);
            box.append(renderKids(n, { ...ctx, hot: { rid, d, max: Number(at(n, 'max-choices') ?? 1), els: [] } }, ['prompt']));
            return box;
        },
        hottext(n, ctx) {
            const e = dress(n, h('span'), ctx);
            const g = ctx.hot;
            const id = at(n, 'identifier') || '';
            e.append(renderKids(n, ctx));
            if (!g) return e;
            const on = !!valueOf(ctx, g.rid)?.v.includes(id);
            e.classList.add('x-hot');
            e.setAttribute('role', 'checkbox');
            e.setAttribute('aria-checked', String(on));
            e.dataset.id = id;
            g.els.push(e);
            if (on) stamp(e, good(ctx, g.rid, id));
            if (!locked(ctx)) {
                e.tabIndex = 0;
                const flip = () => {
                    const was = e.getAttribute('aria-checked') === 'true';
                    const act = () => g.els.filter(x => x.getAttribute('aria-checked') === 'true');
                    if (!was && (g.d.c === 'single' || g.max === 1)) g.els.forEach(x => x.setAttribute('aria-checked', 'false'));
                    else if (!was && g.max > 0 && act().length >= g.max) return toast(`You can choose up to ${g.max}.`);
                    e.setAttribute('aria-checked', String(!was));
                    setRes(ctx, g.rid, mk(g.d.c, g.d.b, act().map(x => x.dataset.id!)));
                };
                e.addEventListener('click', flip);
                e.addEventListener('keydown', ev => {
                    if (ev.key === ' ' || ev.key === 'Enter') {
                        ev.preventDefault();
                        flip();
                    }
                });
            }
            return e;
        },
        'slider-interaction'(n, ctx) {
            const rid = at(n, 'response-identifier') || '';
            const d = declOf(ctx.it, rid);
            const box = frame(n, ctx);
            const lo = at(n, 'lower-bound') || '0';
            const hi = at(n, 'upper-bound') || '100';
            const v = valueOf(ctx, rid)?.v[0];
            const out = h('output', {}, v == null ? 'Move the slider to answer' : String(v));
            const r = h('input', {
                type: 'range',
                min: lo,
                max: hi,
                step: at(n, 'step') || '1',
                'aria-label': 'Choose a value',
                disabled: locked(ctx),
                oninput() {
                    out.textContent = r.value;
                    setRes(ctx, rid, mk(d.c, d.b, [Number(r.value)]));
                },
            });
            r.value = String(v ?? lo);
            const row = h('div', { class: 'x-bar x-notts' }, lo, r, hi, out);
            if (v != null) stamp(row, good(ctx, rid, v));
            box.append(row);
            return box;
        },
        'media-interaction'(n, ctx) {
            const rid = at(n, 'response-identifier');
            const box = frame(n, ctx);
            box.append(renderKids(n, ctx, ['prompt']));
            if (rid) {
                const d = declOf(ctx.it, rid);
                const mediaEl = box.querySelector<HTMLMediaElement>('audio, video');
                if (mediaEl && !locked(ctx)) {
                    let plays = Number(valueOf(ctx, rid)?.v[0] ?? 0);
                    const maxPlays = Number(at(n, 'max-plays') || 0);
                    mediaEl.addEventListener('play', () => {
                        if (maxPlays > 0 && plays >= maxPlays) {
                            mediaEl.pause();
                            toast(`You can play this up to ${maxPlays} time(s).`);
                            return;
                        }
                        plays++;
                        setRes(ctx, rid, mk(d.c, d.b, [plays]));
                    });
                }
            }
            return box;
        },
    };

    function scopeItemCSS(raw: string): string {
        const safe = raw.replace(/@import\b[^;]*;?/gi, '').replace(UNSAFE_CSS, '');
        try {
            const sheet = new CSSStyleSheet();
            sheet.replaceSync(safe);
            const scopeRules = (rules: CSSRuleList): string =>
                [...rules]
                    .map(rule => {
                        if (rule instanceof CSSStyleRule) {
                            const scoped = rule.selectorText
                                .split(',')
                                .map(s => {
                                    let t = s.trim();
                                    if (!t) return t;
                                    t = t.replace(/#(?!q-)([A-Za-z_][\w-]*)/g, '#q-$1');
                                    if (/^(html|body|:root)\b/i.test(t)) return t.replace(/^(html|body|:root)\b/i, '.qti-item-scope');
                                    return `.qti-item-scope ${t}`;
                                })
                                .join(', ');
                            return `${scoped} { ${rule.style.cssText} }`;
                        }
                        if ('cssRules' in rule && (rule as CSSGroupingRule).cssRules) {
                            const gr = rule as CSSGroupingRule;
                            const header = rule.cssText.slice(0, rule.cssText.indexOf('{')).trim();
                            return `${header} {\n${scopeRules(gr.cssRules)}\n}`;
                        }
                        return rule.cssText;
                    })
                    .join('\n');
            return scopeRules(sheet.cssRules);
        } catch {
            return `@scope (.qti-item-scope) {\n${safe}\n}`;
        }
    }

    function cloneSVG(n: Element, ctx: RenderCtx): Element {
        const e = document.createElementNS(SNS, n.localName);
        for (const a of n.attributes) {
            if (/^on/i.test(a.name)) continue;
            if (a.name === 'id' && !ctx.review) e.setAttribute('id', 'q-' + a.value);
            else if (a.name === 'style') {
                if (!UNSAFE_CSS.test(a.value) && !SAFE_URL.test(a.value)) e.setAttribute('style', a.value);
            } else {
                e.setAttribute(a.name, a.value);
            }
        }
        for (const c of n.childNodes) {
            if (c.nodeType === 3 || c.nodeType === 4) e.append(document.createTextNode((c as Text).data));
            else if (c.nodeType === 1) {
                const ce = c as Element;
                if (/^(script|foreignobject)$/i.test(ce.localName)) continue;
                e.append(cloneSVG(ce, ctx));
            }
        }
        return e;
    }

    function renderNode(n: Node, ctx: RenderCtx): Node | null {
        if (n.nodeType === 3 || n.nodeType === 4) return document.createTextNode((n as Text).data);
        if (n.nodeType !== 1) return null;
        const el = n as Element;
        if (isSynth(el)) {
            const e = dress(el, h('span'), ctx);
            e.append(renderKids(el, ctx));
            return e;
        }
        if (el.namespaceURI === MNS || el.localName === 'math') return dress(el, cloneMath(el), ctx);
        if (el.namespaceURI === SNS || el.localName === 'svg') return cloneSVG(el, ctx);
        const k = kind(el);
        if (DROP.has(k)) return null;
        if (k === 'style' || k === 'stylesheet') {
            const href = at(el, 'href')?.trim();
            if (href) {
                const dataCss = /^data:text\/css\s*(?:;([^,]*))?,([\s\S]*)$/i.exec(href);
                if (dataCss) {
                    const isBase64 = /;?\s*base64\b/i.test(dataCss[1] || '');
                    let cssText = '';
                    try {
                        cssText = isBase64 ? atob(dataCss[2].replace(/\s+/g, '')) : decodeURIComponent(dataCss[2]);
                    } catch {
                        cssText = dataCss[2];
                    }
                    return cssText.trim() ? h('style', {}, scopeItemCSS(cssText)) : null;
                }
                if (pkg) {
                    const p = resolvePath(ctx.base, href);
                    const key = pkg.files.has(p) ? p : [...pkg.files.keys()].find(fk => fk.toLowerCase() === p.toLowerCase());
                    if (key) return h('style', {}, scopeItemCSS(decodeBytes(pkg.files.get(key)!)));
                    ctx.it.warn.add('Stylesheet not found: ' + p);
                }
                return null;
            }
            const cssText = el.textContent || '';
            return cssText.trim() ? h('style', {}, scopeItemCSS(cssText)) : null;
        }
        if (Object.hasOwn(R, k)) return R[k](el, ctx);
        if (k.endsWith('-interaction')) {
            ctx.it.warn.add('Unsupported question type: ' + k);
            const e = h('div', { class: 'x-unsup' }, h('strong', {}, 'This question type is not supported yet: ' + k.replace(/-/g, ' ')));
            const p = kids(el, 'prompt')[0];
            if (p) e.append(renderNode(p, ctx)!);
            return e;
        }
        const tag = (TAGS.has(k) ? k : TO_DIV.has(k) ? 'div' : 'span') as keyof HTMLElementTagNameMap;
        if (tag === 'span' && !['span', 'label', 'big', 'tt', 'acronym', 'rb', 'font', 'center'].includes(k)) {
            ctx.it.warn.add('Unknown element shown as plain content: ' + el.localName);
        }
        const e = dress(el, h(tag, tag === 'button' && !el.getAttribute('type') ? { type: 'button' } : {}), ctx);
        e.append(renderKids(el, ctx));
        return e;
    }

    /* ===== Read aloud: page to sentences ===== */
    function sentences(b: { text: string; runs: TtsRun[]; lang: string }): TtsSegment[] {
        let parts: [number, number][];
        try {
            const Seg = (Intl as unknown as { Segmenter: new (l: string, o: { granularity: string }) => { segment: (t: string) => Iterable<{ index: number; segment: string }> } }).Segmenter;
            parts = [...new Seg(b.lang, { granularity: 'sentence' }).segment(b.text)].map(x => [x.index, x.index + x.segment.length]);
        } catch {
            parts = [...b.text.matchAll(/[^.!?।]+[.!?।]*\s*/g)].map(m => [m.index!, m.index! + m[0].length]);
        }
        const out: TtsSegment[] = [];
        const push = (s: number, e: number) => {
            while (s < e && b.text[s] === ' ') s++;
            const t = b.text.slice(s, e).trimEnd();
            if (/[\p{L}\p{N}]/u.test(t)) out.push({ text: t, off: s, runs: b.runs, lang: b.lang });
        };
        for (const [s0, e] of parts) {
            let s = s0;
            while (e - s > 220) {
                let c = b.text.lastIndexOf(', ', s + 218);
                if (c < s + 80) c = b.text.lastIndexOf(' ', s + 218);
                c = c <= s ? s + 218 : c + 1;
                push(s, c);
                s = c;
            }
            push(s, e);
        }
        return out;
    }

    function segments(root: Element): TtsSegment[] {
        const segs: TtsSegment[] = [];
        const state: { buf: { text: string; runs: TtsRun[]; lang: string } | null } = { buf: null };
        const langOf = (el: Element) => el.closest('[lang]')?.getAttribute('lang') || 'en';
        const flush = (pause = 0) => {
            if (state.buf) {
                segs.push(...sentences(state.buf));
                state.buf = null;
            }
            if (pause && segs.length) segs[segs.length - 1].pause = pause;
        };
        const begin = (lang: string) => {
            if (state.buf && state.buf.lang !== lang) flush();
            return (state.buf ??= { text: '', runs: [], lang });
        };
        const say = (t: string, el: Element) => {
            const b = begin(langOf(el));
            b.text += ' ';
            b.runs.push({ s: b.text.length, e: b.text.length + t.length, el });
            b.text += t + ' ';
        };
        (function walk(n: Node) {
            if (n.nodeType === 3) {
                const tn = n as Text;
                if (!tn.data.trim()) {
                    if (state.buf) state.buf.text += ' ';
                    return;
                }
                const b = begin(langOf(tn.parentElement!));
                b.runs.push({ s: b.text.length, e: b.text.length + tn.data.length, node: tn });
                b.text += tn.data.replace(/\s/g, ' ');
                return;
            }
            if (n.nodeType !== 1) return;
            const el = n as HTMLElement;
            if (el.hidden) return;
            const sp: SpeechMeta = speech.get(el) || {};
            const tag = el.localName;
            if (sp.skip || (el.getAttribute('aria-hidden') === 'true' && !sp.keep) || el.matches('button,textarea,audio,video,rt,rp,.x-notts')) return;
            const block = BLOCKS.has(tag);
            const W = WORDS[prim(langOf(el))] || WORDS.en;
            if (block) flush();
            if (el.dataset?.mark) say(`${W[0]} ${el.dataset.mark.toUpperCase()}.`, el.querySelector('.x-letter')!);
            if (sp.audio) {
                flush();
                segs.push({ audio: sp.audio, alt: sp.text || clean(el.textContent || ''), text: '', off: 0, runs: [{ s: 0, e: 1, el }], lang: langOf(el) });
            } else if (sp.text) say(sp.text, el);
            else if (tag === 'img') {
                const img = el as HTMLImageElement;
                if (img.alt) say(`${W[2]}: ${img.alt}.`, el);
            } else if (tag === 'math') say(mathText(el), el);
            else if (tag === 'input') {
                const inp = el as HTMLInputElement;
                if (inp.type === 'text') say(inp.value || W[1], el);
            } else if (tag === 'select') {
                const selEl = el as HTMLSelectElement;
                say(selEl.value ? selEl.selectedOptions[0].text : `${W[1]}, ${W[3]}: ${[...selEl.options].slice(1).map(o => o.text).join(', ')},`, el);
            } else if (el.classList.contains('x-gap') && !el.querySelector('.x-tile')) say(W[1], el);
            else for (const c of el.childNodes) walk(c);
            if (sp.brk) flush(sp.brk);
            if (block) flush();
        })(root);
        flush();
        return segs;
    }

    const HL = !!(CSS.highlights && window.Highlight);
    let lit: Element[] = [];
    function unmark() {
        lit.forEach(e => e.classList.remove('x-speaking'));
        lit = [];
        if (HL) {
            CSS.highlights.delete('x-sent');
            CSS.highlights.delete('x-word');
        }
    }

    function mark(seg: TtsSegment, name: string, a: number, b: number) {
        const A = seg.off + a;
        const B = seg.off + b;
        const ranges: Range[] = [];
        for (const r of seg.runs) {
            if (r.e <= A || r.s >= B) continue;
            const el = r.el || (!HL && r.node?.parentElement);
            if (el) {
                if (name === 'x-sent') {
                    el.classList.add('x-speaking');
                    lit.push(el);
                }
                continue;
            }
            if (!r.node?.isConnected) continue;
            const L = r.node.data.length;
            const g = document.createRange();
            g.setStart(r.node, Math.min(L, Math.max(0, A - r.s)));
            g.setEnd(r.node, Math.min(L, B - r.s));
            ranges.push(g);
        }
        if (HL && ranges.length) {
            const x = new Highlight(...ranges);
            x.priority = name === 'x-word' ? 1 : 0;
            CSS.highlights.set(name, x);
        }
    }

    /* ===== Read aloud: voices and playback ===== */
    const pref = Object.assign({ voice: '', rate: 1, tts: false, debug: false }, store.get('qti-renderer', {}));
    const synth = window.speechSynthesis;
    let voices: SpeechSynthesisVoice[] = [];
    const noVoice = new Set<string>();

    function pickVoice(lang: string): SpeechSynthesisVoice | null {
        const list = voices.length ? voices : synth?.getVoices() || [];
        const p = prim(lang);
        const norm = (l: string) => l.replace('_', '-').toLowerCase();
        const ch = list.find(v => v.voiceURI === pref.voice);
        if (ch && prim(ch.lang) === p) return ch;
        if (p === 'en') {
            return (
                list.find(v => v.name === 'Google UK English Female') ||
                list.find(v => norm(v.lang) === 'en-gb' && /female|sonia|libby|hazel|susan|kate|serena|martha/i.test(v.name)) ||
                list.find(v => norm(v.lang) === 'en-gb') ||
                list.find(v => prim(v.lang) === 'en') ||
                null
            );
        }
        const sameList = list.filter(v => prim(v.lang) === p);
        if (!sameList.length && list.length && !noVoice.has(p)) {
            noVoice.add(p);
            toast(`No voice for "${p}" is available on this device.`);
        }
        return sameList.find(v => /^Google/.test(v.name)) || sameList.find(v => norm(v.lang) === norm(lang)) || sameList[0] || null;
    }

    const Voice = {
        t: undefined as number | undefined,
        u: undefined as SpeechSynthesisUtterance | undefined,
        speak(
            text: string,
            o: { lang: string; onend: () => void; onword: (c: number, l: number) => void; onerror: (err: string) => void }
        ) {
            const busy = synth.speaking || synth.pending;
            synth.cancel();
            const u = (this.u = new SpeechSynthesisUtterance(text));
            const v = pickVoice(o.lang);
            if (v) u.voice = v;
            u.lang = v?.lang || o.lang;
            u.rate = pref.rate;
            u.onboundary = e => {
                if (!e.name || e.name === 'word') {
                    o.onword(e.charIndex, e.charLength || (/^\S+/.exec(text.slice(e.charIndex)) || [''])[0].length);
                }
            };
            u.onend = o.onend;
            u.onerror = e => {
                if (!/interrupted|canceled/.test(e.error)) o.onerror(e.error);
            };
            if (busy) this.t = window.setTimeout(() => synth.speak(u), 60);
            else synth.speak(u);
        },
        cancel() {
            window.clearTimeout(this.t);
            synth?.cancel();
        },
    };

    let active: HTMLButtonElement | null = null;
    const TTS = {
        segs: [] as TtsSegment[],
        i: 0,
        ch: 0,
        pos: 0,
        tok: 0,
        status: 'idle' as 'idle' | 'playing' | 'paused',
        audio: null as HTMLAudioElement | null,
        timer: undefined as number | undefined,
        halt() {
            this.tok++;
            window.clearTimeout(this.timer);
            Voice.cancel();
            if (this.audio) {
                this.pos = this.audio.currentTime;
                this.audio.pause();
                this.audio = null;
            }
        },
        play(s: TtsSegment[]) {
            this.stop();
            if (!s.length) return toast('There is nothing to read here.');
            this.segs = s;
            this.go();
        },
        go() {
            const s = this.segs[this.i];
            if (!s) return this.stop();
            const tok = ++this.tok;
            const live = () => tok === this.tok;
            this.status = 'playing';
            this.ui();
            unmark();
            mark(s, 'x-sent', 0, s.text.length || 1);
            const next = () => {
                if (!live()) return;
                this.audio = null;
                this.i++;
                this.ch = this.pos = 0;
                this.timer = window.setTimeout(() => {
                    if (live()) this.go();
                }, s.pause || 0);
            };
            const talk = (text: string, from: number, words: boolean) => {
                if (!synth) {
                    this.stop();
                    return toast('This browser has no built-in voices.');
                }
                Voice.speak(text.slice(from), {
                    lang: s.lang,
                    onend: next,
                    onword: (c, l) => {
                        if (live() && words) {
                            this.ch = from + c;
                            mark(s, 'x-word', this.ch, this.ch + l);
                        }
                    },
                    onerror: e => {
                        if (live()) {
                            this.stop();
                            toast('The voice stopped: ' + e + '. Try another voice.');
                        }
                    },
                });
            };
            if (s.audio && !s.failed) {
                const a = (this.audio = new Audio(s.audio));
                a.playbackRate = pref.rate;
                if (this.pos) a.currentTime = this.pos;
                a.onended = next;
                a.play().catch(() => {
                    if (!live()) return;
                    this.audio = null;
                    s.failed = true;
                    if (s.alt) talk(s.alt, 0, false);
                    else next();
                });
            } else if (s.audio) {
                if (s.alt) talk(s.alt, 0, false);
                else next();
            } else {
                talk(s.text, this.ch, true);
            }
        },
        toggle() {
            if (this.status === 'playing') {
                this.halt();
                this.status = 'paused';
                this.ui();
            } else this.go();
        },
        stop() {
            this.halt();
            this.segs = [];
            this.i = this.ch = this.pos = 0;
            this.status = 'idle';
            unmark();
            this.ui();
        },
        retune() {
            if (this.status === 'playing') {
                this.halt();
                this.go();
            }
        },
        ui() {
            rootEl.querySelectorAll<HTMLButtonElement>('.x-say').forEach(b => {
                const on = b === active && this.status === 'playing';
                b.classList.toggle('x-on', on);
                b.setAttribute('aria-label', on ? 'Pause' : 'Play this text');
            });
        },
    };

    function loadVoices() {
        voices = synth?.getVoices() || [];
        const p = prim(cur()?.lang || 'en');
        const selEl = $<HTMLSelectElement>('#vVoice');
        selEl.replaceChildren(
            h('option', { value: '' }, 'Automatic'),
            ...[...voices]
                .sort((a, b) => Number(prim(b.lang) === p) - Number(prim(a.lang) === p) || a.name.localeCompare(b.name))
                .map(v => h('option', { value: v.voiceURI }, `${v.name} (${v.lang})`))
        );
        selEl.value = voices.some(v => v.voiceURI === pref.voice) ? pref.voice : '';
    }
    synth?.addEventListener?.('voiceschanged', loadVoices);

    /* ===== Read aloud: play icons ===== */
    function wantsIcon(e: Element): boolean {
        if (e.matches('.x-notts,.x-tray,[data-qti-audio],[data-audio]') || e.closest('[data-qti-audio],[data-audio]')) return false;
        for (let p: Element | null = e; p; p = p.parentElement) if (speech.get(p)?.skip) return false;
        if (e.parentElement?.closest('.x-choice,.x-tile,.x-prompt,.x-order li') || (e.matches('.x-tile') && e.closest('.x-gap'))) return false;
        if (!e.matches('.x-choice,.x-tile,.x-prompt')) {
            if (e.querySelector(INNER_SEL) || (e.matches('td') && e.querySelector('.x-tile'))) return false;
            if (e.localName === 'div' && ![...e.childNodes].some(n => n.nodeType === 3 && (n as Text).data.trim())) return false;
        }
        return segments(e).length > 0;
    }

    function playIcon(e: Element) {
        const b = h('button', {
            type: 'button',
            class: 'x-say',
            'aria-label': 'Play this text',
            onkeydown: (ev: Event) => ev.stopPropagation(),
            onclick(ev: Event) {
                ev.preventDefault();
                ev.stopPropagation();
                if (active === b && TTS.status !== 'idle') return TTS.toggle();
                active = b;
                TTS.play(segments(e));
            },
        });
        return b;
    }

    function icons() {
        for (const root of [$('#body'), $('#explain')]) {
            if (!pref.tts) {
                root.querySelectorAll('.x-say').forEach(b => b.remove());
                continue;
            }
            for (const e of root.querySelectorAll(TEXT_SEL)) {
                if (e.querySelector('.x-say') || !wantsIcon(e)) continue;
                const text = e.matches('.x-choice,.x-order li') && e.querySelector(':scope>div');
                const para = e.matches('.x-prompt') && e.firstElementChild?.matches('p,div') && e.firstElementChild;
                if (text) text.before(playIcon(e));
                else (para || e).prepend(playIcon(e));
            }
        }
    }

    const watch = new MutationObserver(icons);
    for (const id of ['#body', '#explain']) watch.observe($(id), { childList: true, subtree: true });

    /* ===== Screen ===== */
    function debug() {
        const it = cur();
        $('#debug').hidden = !pref.debug || !it;
        if (!it) return;
        const show = (o: Record<string, QtiValue>) =>
            Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v ? (v.c === 'single' ? v.v[0] : v.v) : null]));
        const J = (o: unknown) => JSON.stringify(o, null, 2);
        $('#dState').textContent = J({
            responses: show(it.st.res),
            showFeedback: !!it.result,
            hasResponse: Object.values(it.st.res).some(Boolean),
            isCorrect: it.result ? it.result.correct : null,
            score: it.result?.score ?? null,
            maxScore: it.result?.max ?? null,
        });
        $('#dOut').textContent = J(show(it.st.out));
        $('#sWarn').textContent = `Warnings (${it.warn.size})`;
        $('#dWarn').textContent = [...it.warn].join('\n') || 'None';
        $('#dMeta').textContent = J({
            identifier: it.id,
            title: it.title,
            language: it.lang,
            version: it.root.namespaceURI || 'not stated',
            adaptive: it.adaptive,
            file: it.path,
            attempts: it.attempts,
            responses: Object.values(it.res).map(d => ({ identifier: d.id, cardinality: d.c, baseType: d.b, correct: d.correct?.v ?? null })),
            outcomes: Object.keys(it.out),
        });
        $('#dXml').textContent = it.text;
    }

    function draw() {
        const it = cur()!;
        const box = $('#body');
        const r = it.result;
        TTS.stop();
        stopCustomAudio();
        it.checks = [];
        it.pre = [];
        $('#qtitle').textContent = `Question ${idx + 1}` + (it.title ? ': ' + it.title : '');
        for (const e of [$('#qtitle'), box, $('#explain')]) e.setAttribute('lang', it.lang);
        box.classList.add('qti-item-scope');
        $('#explain').classList.add('qti-item-scope');
        box.replaceChildren();
        for (const ss of kids(it.root, 'stylesheet')) {
            const sNode = renderNode(ss, { it, base: it.path, cats: new Map() });
            if (sNode) box.append(sNode);
        }
        const stim = h('section', { class: 'x-stim', tabindex: '0', 'aria-label': 'Passage' });
        for (const ref of kids(it.root, 'assessment-stimulus-ref')) {
            const p = resolvePath(it.path, at(ref, 'href') || '');
            const d = pkg?.docs.get(p);
            if (!d) {
                it.warn.add('Passage not found: ' + p);
                continue;
            }
            const sr = d.doc.documentElement;
            const b = kids(sr, 'stimulus-body')[0];
            if (b) stim.append(renderNode(b, { it, base: p, cats: catalogs(sr, p, it) })!);
        }
        const ctx: RenderCtx = { it, base: it.path, cats: catalogs(it.root, it.path, it) };
        const body = kids(it.root, 'item-body')[0] || kids(it.root, 'stimulus-body')[0];
        const main = h('div');
        if (body) main.append(renderNode(body, ctx)!);
        else it.warn.add('This item has no body.');
        const split = stim.hasChildNodes();
        if (split) box.append(stim);
        box.append(main);
        box.classList.toggle('x-split', split);
        const qs = body ? [...body.getElementsByTagName('*')].filter(e => kind(e).endsWith('-interaction')) : [];
        $('#type').textContent = [...new Set(qs.map(q => kind(q).replace('-interaction', '').replace(/-/g, ' ')))].join(', ') || 'content only';
        $('#ident').textContent = it.id;
        $('#bSubmit').hidden = !!r || !qs.length;
        $('#result').hidden = !r;
        const ex = $('#explain');
        ex.replaceChildren();
        if (r) {
            const part = !r.correct && Number(r.score) > 0;
            const v = $('#verdict');
            v.className = r.correct ? 'x-okc' : r.correct === false && !part ? 'x-badc' : '';
            v.textContent =
                (r.correct == null ? 'Answer saved. ' + (r.why || '') : r.correct ? 'Correct' : part ? 'Partly correct' : 'Not correct') +
                (r.score != null ? `. Score: ${nice(r.score)}${r.max != null ? ' out of ' + nice(r.max) : ''}` : '');
            const fbNodes = kids(it.root, 'modal-feedback').map(m => renderNode(m, ctx)).filter((x): x is HTMLElement => Boolean(x));
            const fbText = fbNodes.map(f => f.textContent || '').join(' ') + (main.textContent || '');
            const answerNodes: Node[] = [];
            if (!r.correct && !/correct answer/i.test(fbText)) {
                const view: Node[] = [];
                const list = h('ul');
                for (const q of qs) {
                    const rid = at(q, 'response-identifier') || '';
                    const d = it.res[rid];
                    if (!d?.correct) continue;
                    if (BLOCK_Q.includes(kind(q))) view.push(renderNode(q, { ...ctx, review: true })!);
                    else list.append(h('li', {}, d.correct.v.map(x => it.labels[rid + '|' + x] ?? String(x)).join(', ')));
                }
                if (list.children.length) view.push(list);
                if (view.length) answerNodes.push(h('h3', {}, 'Correct answer'), ...view);
            }
            const explainNodes: Node[] = [...fbNodes];
            if (answerNodes.length) explainNodes.push(h('div', { class: 'x-fbcard x-answer' }, ...answerNodes));
            if (explainNodes.length) ex.append(...explainNodes);
            ex.hidden = !ex.hasChildNodes();
        }
        $('#pager').hidden = (pkg?.items.length || 0) < 2;
        const pick = $<HTMLSelectElement>('#pick');
        pick.replaceChildren(...(pkg?.items || []).map((x, i) => h('option', { value: String(i) }, `${i + 1} of ${pkg!.items.length}${x.title ? ': ' + x.title : ''}`)));
        pick.value = String(idx);
        $<HTMLButtonElement>('#bPrev').disabled = idx === 0;
        $<HTMLButtonElement>('#bNext').disabled = idx === (pkg?.items.length || 1) - 1;
        $('#meta').hidden = $('#card').hidden = false;
        loadVoices();
        debug();
        options.onRender?.();
    }

    function submit(force = false) {
        const it = cur();
        if (!it || it.result) return;
        it.pre.forEach(f => f());
        if (force !== true) {
            const msg = it.checks.map(f => f()).find(Boolean);
            if (msg) return toast(msg);
            if (!Object.values(it.st.res).some(Boolean)) return toast('Answer the question first.');
        }
        it.attempts++;
        const r = score(it, it.st.res, it.adaptive ? it.st.out : null);
        const max = maxScore(it);
        const ds = Object.values(it.res).filter(d => d.correct);
        it.st.out = r.out;
        const correct = r.score != null ? (max != null ? r.score >= max : r.score > 0) : ds.length ? ds.every(d => vmatch(it.st.res[d.id], d.correct)) : null;
        it.result = { score: r.score, max, why: r.why, correct };
        draw();
        $('#verdict').focus();
    }

    function startClock() {
        window.clearInterval(clockT);
        left = Math.floor(Number($<HTMLInputElement>('#sec').value) || 0);
        $('#clock').textContent = '';
        if (left <= 0 || !cur() || cur()!.result) return;
        const show = () => { $('#clock').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`; };
        show();
        clockT = window.setInterval(() => {
            if (!cur() || cur()!.result) return window.clearInterval(clockT);
            left--;
            show();
            if (left <= 0) {
                window.clearInterval(clockT);
                toast('Time is up. Your answer was submitted.');
                submit(true);
            }
        }, 1000);
    }

    const toCard = () => $('#card').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const fail = (e: unknown) => {
        console.error(e);
        $('#err').textContent = e instanceof Error ? e.message : String(e);
    };

    function openItem(i: number) {
        idx = i;
        $<HTMLTextAreaElement>('#xml').value = cur()!.text;
        draw();
        startClock();
    }

    function load(files: Map<string, Uint8Array>) {
        $('#err').textContent = '';
        try {
            buildPackage(files);
            openItem(0);
        } catch (e) {
            fail(e);
        }
    }

    async function openFiles(list: File[]) {
        try {
            const files = new Map<string, Uint8Array>();
            for (const f of list) {
                const b = await f.arrayBuffer();
                const u = new Uint8Array(b);
                if (u[0] === 0x50 && u[1] === 0x4B) {
                    for (const [k, v] of await unzip(b)) files.set(k, v);
                } else {
                    files.set(f.name, u);
                }
            }
            if (files.size) load(files);
        } catch (e) {
            fail(e);
        }
    }

    function preview() {
        const t = $<HTMLTextAreaElement>('#xml').value;
        $('#err').textContent = '';
        if (!t.trim()) {
            $('#err').textContent = 'Paste some QTI code first.';
            return;
        }
        try {
            const item = makeItem(cur()?.path || 'pasted.xml', t);
            if (cur() && pkg) pkg.items[idx] = item;
            else {
                pkg = { files: new Map(), docs: new Map(), urls: new Map(), items: [item] };
                idx = 0;
            }
            draw();
            startClock();
            toCard();
        } catch (e) {
            fail(e);
        }
    }

    function clearAll() {
        TTS.stop();
        stopCustomAudio();
        window.clearInterval(clockT);
        freeURLs();
        pkg = null;
        idx = 0;
        $<HTMLTextAreaElement>('#xml').value = '';
        $('#err').textContent = '';
        $('#meta').hidden = $('#card').hidden = $('#debug').hidden = true;
        $('#xml').focus();
    }

    function applyPref() {
        $('#reader').hidden = !pref.tts;
        $<HTMLInputElement>('#ttsOn').checked = pref.tts;
        $<HTMLSelectElement>('#vRate').value = String(pref.rate);
        $('#bDebug').textContent = pref.debug ? 'Hide debug' : 'Show debug';
        store.set('qti-renderer', pref);
        debug();
    }

    $('#bParse').onclick = preview;
    $('#bClear').onclick = clearAll;
    $('#bSubmit').onclick = () => submit();
    $('#bReset').onclick = () => {
        if (!cur()) return;
        resetItem(cur()!);
        draw();
        startClock();
        toCard();
    };
    $('#bOpen').onclick = () => $<HTMLInputElement>('#file').click();
    $<HTMLInputElement>('#file').onchange = e => {
        const inp = e.target as HTMLInputElement;
        if (inp.files) openFiles([...inp.files]);
        inp.value = '';
    };
    $('#bPrev').onclick = () => openItem(idx - 1);
    $('#bNext').onclick = () => openItem(idx + 1);
    $<HTMLSelectElement>('#pick').onchange = e => openItem(+(e.target as HTMLSelectElement).value);
    $<HTMLInputElement>('#sec').onchange = startClock;
    $('#bDebug').onclick = () => {
        pref.debug = !pref.debug;
        applyPref();
    };
    $<HTMLInputElement>('#ttsOn').onchange = e => {
        pref.tts = (e.target as HTMLInputElement).checked;
        if (!pref.tts) TTS.stop();
        applyPref();
        icons();
    };
    $<HTMLSelectElement>('#vRate').onchange = e => {
        pref.rate = +(e.target as HTMLSelectElement).value;
        applyPref();
        TTS.retune();
    };
    $<HTMLSelectElement>('#vVoice').onchange = e => {
        pref.voice = (e.target as HTMLSelectElement).value;
        applyPref();
        TTS.retune();
    };
    $('#xml').addEventListener('keydown', e => {
        const ke = e as KeyboardEvent;
        if ((ke.ctrlKey || ke.metaKey) && ke.key === 'Enter') {
            ke.preventDefault();
            preview();
        }
    });

    const sampleSelect = $<HTMLSelectElement>('#sample');
    sampleSelect.replaceChildren(h('option', { value: '' }, 'Load a sample'));
    for (const k of Object.keys(QTI_SAMPLES)) sampleSelect.append(h('option', { value: k }, k));
    sampleSelect.onchange = e => {
        const selEl = e.target as HTMLSelectElement;
        const k = selEl.value;
        if (k) load(new Map([['sample.xml', new TextEncoder().encode(QTI_SAMPLES[k])]]));
        selEl.value = '';
    };

    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const onDragOver = (e: DragEvent) => {
        if (hasFiles(e)) {
            e.preventDefault();
            $('#xml').classList.add('x-over');
        }
    };
    const onDragLeave = () => $('#xml').classList.remove('x-over');
    const onDrop = (e: DragEvent) => {
        $('#xml').classList.remove('x-over');
        if (hasFiles(e)) {
            e.preventDefault();
            if (e.dataTransfer?.files) openFiles([...e.dataTransfer.files]);
        }
    };
    const onPageHide = () => TTS.stop();

    document.addEventListener('dragover', onDragOver);
    document.addEventListener('dragleave', onDragLeave);
    document.addEventListener('drop', onDrop);
    window.addEventListener('pagehide', onPageHide);

    applyPref();
    loadVoices();

    if (options.initialXml?.trim()) {
        $<HTMLTextAreaElement>('#xml').value = options.initialXml;
        preview();
    }

    return () => {
        TTS.stop();
        stopCustomAudio();
        window.clearInterval(clockT);
        window.clearTimeout(toastT);
        watch.disconnect();
        freeURLs();
        synth?.removeEventListener?.('voiceschanged', loadVoices);
        document.removeEventListener('dragover', onDragOver);
        document.removeEventListener('dragleave', onDragLeave);
        document.removeEventListener('drop', onDrop);
        window.removeEventListener('pagehide', onPageHide);
    };
}
