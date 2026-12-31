import { compile } from './graphMath.ts';
import type { GraphObject } from './graphProject';

export function curve(
  o: GraphObject,
  constants: Record<string, number>,
  dim: number,
  customFns: Record<string, (a: number, b?: number) => number> = {},
) {
  if (o.kind === 'Parametric') {
    const parts = o.formula.split(';');
    if (parts.length !== dim) throw Error('Separate ' + dim + ' coordinate expressions with semicolons.');
    const f = parts.map((part) => compile(part, constants, 't', customFns));
    return (t: number) => f.map((fn) => fn(t, 0));
  }
  if (o.kind === 'Polar') {
    const radius = compile(o.formula.replace(/^\s*r\s*=/, ''), constants, 't', customFns);
    return (t: number) => {
      const r = radius(t, 0);
      return [r * Math.cos(t), r * Math.sin(t)];
    };
  }
  const f = compile(
    o.formula.replace(/^\s*(?:y|[a-zA-Z]\w*\s*\(\s*x\s*\))\s*=/, ''),
    constants,
    'x',
    customFns,
  );
  return (x: number) => [x, f(x, 0)];
}

// Sample a bounded grid in screen coordinates. Split cells into triangles to
// disambiguate cells where the contour crosses all four edges.
export function contour(
  source: string,
  constants: Record<string, number>,
  world: (x: number, y: number) => number[],
  width: number,
  height: number,
) {
  const sides = source.split('=');
  if (sides.length > 2 || /[<>]/.test(source)) throw Error('Enter one equality, such as x^2 + y^2 = 9.');
  const left = compile(sides[0], constants, 'xy');
  const right = compile(sides[1] ?? '0', constants, 'xy');
  return contourField((x, y) => left(x, y) - right(x, y), world, width, height);
}

export function contourField(
  field: (x: number, y: number) => number,
  world: (x: number, y: number) => number[],
  width: number,
  height: number,
  shaded = false,
) {
  function value(px: number, py: number) {
    const [x, y] = world(px, py);
    return field(x, y);
  }
  const step = 5;
  const samples = Array.from({ length: height / step + 1 }, (_, j) =>
    Array.from({ length: width / step + 1 }, (_, i) => [i * step, j * step, value(i * step, j * step)]),
  );
  let d = '', fill = '';
  let label: number[] | undefined;
  function triangle(points: number[][]) {
    const hits: number[][] = [];
    for (let i = 0; i < 3; i++) {
      const a = points[i],
        b = points[(i + 1) % 3];
      if (![a[2], b[2]].every(Number.isFinite)) return;
      if (a[2] < 0 === b[2] < 0) continue;
      const t = a[2] / (a[2] - b[2]);
      const x = a[0] + (b[0] - a[0]) * t,
        y = a[1] + (b[1] - a[1]) * t;
      // Reject sign changes at poles.
      if (!(Math.abs(value(x, y)) <= Math.max(Math.abs(a[2]), Math.abs(b[2])))) return;
      hits.push([x, y]);
    }
    if (shaded) {
      const area: number[][] = [];
      let index = 0;
      for (let i = 0; i < 3; i++) {
        const a = points[i], b = points[(i + 1) % 3];
        if (a[2] <= 0) area.push(a.slice(0, 2));
        if ((a[2] < 0) !== (b[2] < 0)) area.push(hits[index++]);
      }
      if (area.length >= 3) fill += 'M' + area.map((p) => p.map((n) => n.toFixed(2)).join(',')).join('L') + 'Z';
    }
    if (hits.length === 2) {
      label ??= hits[0];
      d += 'M' + hits.map((p) => p.map((n) => n.toFixed(2)).join(',')).join('L');
    }
  }
  for (let j = 1; j < samples.length; j++)
    for (let i = 1; i < samples[j].length; i++) {
      const a = samples[j - 1][i - 1],
        b = samples[j - 1][i],
        c = samples[j][i],
        e = samples[j][i - 1];
      if (a[2] < 0 === b[2] < 0 && a[2] < 0 === c[2] < 0 && a[2] < 0 === e[2] < 0) {
        if (shaded && a[2] <= 0 && [a[2], b[2], c[2], e[2]].every(Number.isFinite))
          fill += 'M' + a[0] + ',' + a[1] + 'h' + step + 'v' + step + 'h-' + step + 'Z';
        continue;
      }
      triangle([a, b, c]);
      triangle([a, c, e]);
    }
  return { d, label, fill };
}
