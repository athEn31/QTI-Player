import { createElement, type ReactNode } from 'react';
import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { MathML } from 'mathjax-full/js/input/mathml.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { browserAdaptor } from 'mathjax-full/js/adaptors/browserAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js';

RegisterHTMLHandler(browserAdaptor());
const engine = mathjax.document('', {
  InputJax: [new TeX({ packages: ['base', 'ams'], maxMacros: 200, maxBuffer: 4096 }), new MathML()],
  OutputJax: new SVG({ fontCache: 'none' }),
});
const tags = new Set(
  'math mrow mi mn mo ms mtext mspace mfrac msqrt mroot mstyle msub msup msubsup mover munder munderover mtable mtr mtd mfenced menclose mpadded mphantom mmultiscripts mprescripts none'.split(
    ' ',
  ),
);
function presentation(source: string) {
  if (/<!|<\?/.test(source)) throw Error('Use presentation MathML only.');
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.documentElement.localName !== 'math') throw Error('Enter valid MathML with a math root.');
  const nodes = doc.querySelectorAll('*');
  if (nodes.length > 200) throw Error('Simplify the MathML label.');
  for (const node of nodes) {
    if (!tags.has(node.localName) || node.prefix) throw Error('Unsupported MathML element.');
    for (const attr of Array.from(node.attributes)) {
      if (
        ![
          'mathvariant',
          'display',
          'stretchy',
          'fence',
          'separator',
          'accent',
          'open',
          'close',
          'separators',
          'notation',
          'xmlns',
        ].includes(attr.name)
      )
        node.removeAttributeNode(attr);
    }
  }
  return new XMLSerializer().serializeToString(doc.documentElement);
}
// Rebuild only the vector primitives needed by the math output. Never insert source markup.
function vector(node: Element, key: number): ReactNode {
  const tag = node.localName;
  if (!['g', 'path', 'rect', 'line', 'polygon', 'polyline', 'text', 'circle', 'ellipse'].includes(tag))
    return null;
  const props: Record<string, string | number> = { key };
  for (const attr of Array.from(node.attributes)) {
    if (
      [
        'd',
        'transform',
        'points',
        'x',
        'y',
        'width',
        'height',
        'x1',
        'y1',
        'x2',
        'y2',
        'cx',
        'cy',
        'r',
        'rx',
        'ry',
      ].includes(attr.name)
    )
      props[attr.name] = attr.value;
    if (['stroke', 'fill'].includes(attr.name) && ['none', 'currentColor'].includes(attr.value))
      props[attr.name] = attr.value;
    if (attr.name === 'stroke-width') props.strokeWidth = attr.value;
  }
  return createElement(tag, props, tag === 'text' ? node.textContent : Array.from(node.children, vector));
}
type Equation = { width: number; height: number; top: number; viewBox: string; content: ReactNode };
const cache = new Map<string, Equation>();
export function typeset(source: string, mode: string): Equation {
  const key = mode + source;
  const cached = cache.get(key);
  if (cached) return cached;
  try {
    const tex = mode === 'LaTeX';
    const math = tex
      ? source
          .trim()
          .replace(/^\$\$?([\s\S]*?)\$\$?$/, '$1')
          .replace(/^\\\(([\s\S]*)\\\)$/, '$1')
      : presentation(source);
    if (
      !math.trim() ||
      (tex &&
        /\\(?:def|let|newcommand|renewcommand|require|href|style|class|cssId|includegraphics|label|ref|tag)\b/.test(
          math,
        ))
    )
      throw Error();
    const container = engine.convert(math, { format: tex ? 'TeX' : 'MathML', display: false }) as HTMLElement;
    const svg = container.querySelector('svg');
    if (!svg || svg.querySelector('[data-mml-node=merror], [data-mjx-error]')) throw Error();
    const viewBox = svg.getAttribute('viewBox')!;
    const [, top, width, height] = viewBox.split(/\s+/).map(Number);
    if (!(width > 0 && height > 0 && width < 100000 && height < 30000)) throw Error();
    const result = {
      width: width / 1000,
      height: height / 1000,
      top: top / 1000,
      viewBox,
      content: Array.from(svg.children, vector),
    };
    if (cache.size >= 64) cache.delete(cache.keys().next().value!);
    cache.set(key, result);
    return result;
  } catch {
    throw Error(
      'Check the ' + mode + ' expression. Use a single formula without scripts or external references.',
    );
  }
}
