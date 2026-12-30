const DROP_TAGS = new Set(['script', 'iframe', 'frame', 'embed', 'object', 'meta', 'base', 'link', 'noscript', 'form']);
const UNSAFE_CSS = /expression\s*\(|-moz-binding|javascript\s*:|vbscript\s*:/i;
const SAFE_URL = /url\s*\(\s*(['"]?)(?!https:\/\/|data:image\/|#)[^)]+\1\s*\)/i;
const SNS = 'http://www.w3.org/2000/svg';
const TEXT_SEL = 'p,h1,h2,h3,h4,h5,h6,li,th,td,blockquote,figcaption,div';
const INNER_SEL = 'p,h1,h2,h3,h4,h5,h6,li,table,blockquote';
const BLOCKS = new Set('p div ul ol li dl dt dd table thead tbody tr td th caption blockquote pre h1 h2 h3 h4 h5 h6 figure figcaption label'.split(' '));

const prim = (l?: string | null) => (l || '').toLowerCase().split(/[-_]/)[0];
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function scopePreviewCSS(raw: string): string {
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
                                const t = s.trim();
                                if (!t) return t;
                                if (/^(html|body|:root)\b/i.test(t)) return t.replace(/^(html|body|:root)\b/i, '.html-preview-body');
                                return `.html-preview-body ${t}`;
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
        return `@scope (.html-preview-body) {\n${safe}\n}`;
    }
}

function sanitizeNode(n: Node): Node | null {
    if (n.nodeType === 3 || n.nodeType === 4) return document.createTextNode((n as Text).data);
    if (n.nodeType !== 1) return null;
    const el = n as Element;
    const tag = el.localName.toLowerCase();
    if (DROP_TAGS.has(tag)) return null;

    if (tag === 'style') {
        const css = el.textContent || '';
        if (!css.trim()) return null;
        const s = document.createElement('style');
        s.textContent = scopePreviewCSS(css);
        return s;
    }

    const out = el.namespaceURI === SNS || tag === 'svg'
        ? document.createElementNS(SNS, el.localName)
        : document.createElement(tag);

    for (const a of el.attributes) {
        const name = a.name.toLowerCase();
        if (name.startsWith('on') || name === 'srcdoc') continue;
        if ((name === 'src' || name === 'href' || name === 'poster') && !/^(https:\/\/|data:(image|audio|video)\/|#)/i.test(a.value.trim())) {
            continue;
        }
        if (name === 'style') {
            if (!UNSAFE_CSS.test(a.value) && !SAFE_URL.test(a.value)) out.setAttribute('style', a.value);
            continue;
        }
        out.setAttribute(a.name, a.value);
    }

    if (tag === 'a' && out.getAttribute('href')) {
        out.setAttribute('target', '_blank');
        out.setAttribute('rel', 'noopener noreferrer');
    }
    if (tag === 'button' && !out.getAttribute('type')) {
        out.setAttribute('type', 'button');
    }

    for (const c of el.childNodes) {
        const child = sanitizeNode(c);
        if (child) out.appendChild(child);
    }
    return out;
}

export function renderSafeHtml(html: string, target: HTMLElement) {
    target.replaceChildren();
    if (!html.trim()) return;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const frag = document.createDocumentFragment();
    for (const node of [...doc.head.childNodes]) {
        if (node.nodeType === 1 && (node as Element).localName.toLowerCase() === 'style') {
            const s = sanitizeNode(node);
            if (s) frag.appendChild(s);
        }
    }
    for (const node of [...doc.body.childNodes]) {
        const s = sanitizeNode(node);
        if (s) frag.appendChild(s);
    }
    target.appendChild(frag);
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
}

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
    const flush = () => {
        if (state.buf) {
            segs.push(...sentences(state.buf));
            state.buf = null;
        }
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
        if (el.hidden || el.getAttribute('aria-hidden') === 'true' || el.matches('button,textarea,audio,video,style,.x-say,.x-notts')) return;
        const block = BLOCKS.has(el.localName);
        if (block) flush();
        if (el.localName === 'img') {
            const img = el as HTMLImageElement;
            if (img.alt) say(`Image: ${img.alt}.`, el);
        } else if (el.localName === 'input' && (el as HTMLInputElement).type === 'text') {
            say((el as HTMLInputElement).value || 'blank', el);
        } else {
            for (const c of el.childNodes) walk(c);
        }
        if (block) flush();
    })(root);
    flush();
    return segs;
}

export function mountHtmlTTS(
    bodyEl: HTMLElement,
    rateSelect: HTMLSelectElement,
    voiceSelect: HTMLSelectElement,
    onToast: (msg: string) => void
) {
    const synth = window.speechSynthesis;
    const HL = !!(CSS.highlights && window.Highlight);
    let voices: SpeechSynthesisVoice[] = [];
    let activeBtn: HTMLButtonElement | null = null;
    let lit: Element[] = [];
    let enabled = false;
    let rate = 1;
    let voiceUri = '';

    const pref = (() => {
        try {
            return JSON.parse(localStorage.getItem('qti-renderer') || 'null') || {};
        } catch {
            return {};
        }
    })();
    rate = Number(pref.rate) || 1;
    voiceUri = String(pref.voice || '');
    rateSelect.value = String(rate);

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

    function pickVoice(lang: string): SpeechSynthesisVoice | null {
        const list = voices.length ? voices : synth?.getVoices() || [];
        const p = prim(lang);
        const norm = (l: string) => l.replace('_', '-').toLowerCase();
        const ch = list.find(v => v.voiceURI === voiceUri);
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
        return sameList.find(v => /^Google/.test(v.name)) || sameList.find(v => norm(v.lang) === norm(lang)) || sameList[0] || null;
    }

    let speakTimer: number | undefined;
    let currentUtterance: SpeechSynthesisUtterance | undefined;
    const TTS = {
        segs: [] as TtsSegment[],
        i: 0,
        ch: 0,
        tok: 0,
        status: 'idle' as 'idle' | 'playing' | 'paused',
        halt() {
            this.tok++;
            window.clearTimeout(speakTimer);
            synth?.cancel();
        },
        play(s: TtsSegment[]) {
            this.stop();
            if (!s.length) return onToast('There is nothing to read here.');
            this.segs = s;
            this.go();
        },
        go() {
            const s = this.segs[this.i];
            if (!s) return this.stop();
            if (!synth) {
                this.stop();
                return onToast('This browser has no built-in voices.');
            }
            const tok = ++this.tok;
            const live = () => tok === this.tok;
            this.status = 'playing';
            this.ui();
            unmark();
            mark(s, 'x-sent', 0, s.text.length || 1);
            const busy = synth.speaking || synth.pending;
            synth.cancel();
            const textSlice = s.text.slice(this.ch);
            const u = (currentUtterance = new SpeechSynthesisUtterance(textSlice));
            const v = pickVoice(s.lang);
            if (v) u.voice = v;
            u.lang = v?.lang || s.lang;
            u.rate = rate;
            const baseOffset = this.ch;
            u.onboundary = e => {
                if (!live()) return;
                if (!e.name || e.name === 'word') {
                    const len = e.charLength || (/^\S+/.exec(textSlice.slice(e.charIndex)) || [''])[0].length;
                    this.ch = baseOffset + e.charIndex;
                    mark(s, 'x-word', this.ch, this.ch + len);
                }
            };
            u.onend = () => {
                if (!live()) return;
                this.i++;
                this.ch = 0;
                this.go();
            };
            u.onerror = e => {
                if (live() && !/interrupted|canceled/.test(e.error)) {
                    this.stop();
                    onToast('The voice stopped: ' + e.error + '. Try another voice.');
                }
            };
            if (busy) speakTimer = window.setTimeout(() => { if (live() && currentUtterance === u) synth.speak(u); }, 60);
            else synth.speak(u);
        },
        toggle() {
            if (this.status === 'playing') {
                this.halt();
                this.status = 'paused';
                this.ui();
            } else {
                this.go();
            }
        },
        stop() {
            this.halt();
            this.segs = [];
            this.i = this.ch = 0;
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
            bodyEl.querySelectorAll<HTMLButtonElement>('.x-say').forEach(b => {
                const on = b === activeBtn && this.status === 'playing';
                b.classList.toggle('x-on', on);
                b.setAttribute('aria-label', on ? 'Pause' : 'Play this text');
            });
        },
    };

    function loadVoices() {
        voices = synth?.getVoices() || [];
        voiceSelect.replaceChildren(
            (() => {
                const opt = document.createElement('option');
                opt.value = '';
                opt.textContent = 'Automatic';
                return opt;
            })(),
            ...[...voices]
                .sort((a, b) => Number(prim(b.lang) === 'en') - Number(prim(a.lang) === 'en') || a.name.localeCompare(b.name))
                .map(v => {
                    const opt = document.createElement('option');
                    opt.value = v.voiceURI;
                    opt.textContent = `${v.name} (${v.lang})`;
                    return opt;
                })
        );
        voiceSelect.value = voices.some(v => v.voiceURI === voiceUri) ? voiceUri : '';
    }

    function wantsIcon(e: Element): boolean {
        if (e.matches('.x-notts,.x-say') || e.closest('.x-say')) return false;
        if (e.querySelector(INNER_SEL)) return false;
        if (e.localName === 'div' && ![...e.childNodes].some(n => n.nodeType === 3 && (n as Text).data.trim())) return false;
        return segments(e).length > 0;
    }

    function refreshIcons() {
        if (!enabled) {
            bodyEl.querySelectorAll('.x-say').forEach(b => b.remove());
            return;
        }
        for (const e of bodyEl.querySelectorAll(TEXT_SEL)) {
            if (e.querySelector('.x-say') || !wantsIcon(e)) continue;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'x-say';
            b.setAttribute('aria-label', 'Play this text');
            b.addEventListener('keydown', ev => ev.stopPropagation());
            b.addEventListener('click', ev => {
                ev.preventDefault();
                ev.stopPropagation();
                if (activeBtn === b && TTS.status !== 'idle') return TTS.toggle();
                activeBtn = b;
                TTS.play(segments(e));
            });
            e.prepend(b);
        }
    }

    const observer = new MutationObserver(refreshIcons);
    observer.observe(bodyEl, { childList: true, subtree: true });
    synth?.addEventListener?.('voiceschanged', loadVoices);
    loadVoices();

    rateSelect.onchange = () => {
        rate = Number(rateSelect.value) || 1;
        TTS.retune();
    };
    voiceSelect.onchange = () => {
        voiceUri = voiceSelect.value;
        TTS.retune();
    };

    const onPageHide = () => TTS.stop();
    window.addEventListener('pagehide', onPageHide);

    return {
        setEnabled(next: boolean) {
            enabled = next;
            if (!enabled) TTS.stop();
            refreshIcons();
        },
        refreshIcons,
        stop: () => TTS.stop(),
        dispose() {
            TTS.stop();
            observer.disconnect();
            synth?.removeEventListener?.('voiceschanged', loadVoices);
            window.removeEventListener('pagehide', onPageHide);
        },
    };
}

export const HTML_SAMPLE = `<style>
  .hero {
    padding: 20px;
    border-radius: 14px;
    background: #f0f6ff;
    border: 1px solid #cbd7e5;
  }
  .hero h2 {
    margin: 0 0 8px;
    color: #15294b;
  }
  .badge {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 99px;
    background: #15294b;
    color: #fff;
    font-size: 12px;
    font-weight: 600;
  }
</style>
<div class="hero">
  <span class="badge">Sample HTML</span>
  <h2>Welcome to the HTML Viewer</h2>
  <p>Edit the HTML and CSS on the left, drag the centre divider to resize panes, or enable TTS above to listen to any paragraph.</p>
</div>`;

export { clean };
