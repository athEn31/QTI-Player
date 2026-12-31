import { curve } from './graphCurves.ts';
import { compile, splitExpressions } from './graphMath.ts';
import type { GraphObject } from './graphProject';

export type Pt = [number, number];
export type CustomFns = Record<string, (a: number, b?: number) => number>;

const EPS = 1e-9;
const MERGE_DIST = 1e-5;

function parseCoords(
  source: string,
  constants: Record<string, number>,
  customFns: CustomFns,
): number[] {
  const nums = splitExpressions(source.replace(/;\s*$/, ''), ',;')
    .map((t) => compile(t, constants, '', customFns)(0, 0));
  if (nums.some((n) => !Number.isFinite(n) || Math.abs(n) >= 1e8)) {
    throw Error('Invalid coordinates');
  }
  return nums;
}

function dedupeAndSort(pts: Pt[]): Pt[] {
  const unique: Pt[] = [];
  for (const p of pts) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    if (!unique.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < MERGE_DIST)) {
      unique.push(p);
    }
  }
  unique.sort((a, b) => (Math.abs(a[0] - b[0]) > 1e-7 ? a[0] - b[0] : a[1] - b[1]));
  return unique;
}

function isLinear(kind: GraphObject['kind']): boolean {
  return kind === 'Line' || kind === 'Ray' || kind === 'Segment' || kind === 'Vector';
}

function inLinearBounds(kind: GraphObject['kind'], t: number): boolean {
  if (kind === 'Line') return true;
  return t >= -EPS && (kind === 'Ray' || t <= 1 + EPS);
}

function intersectLinearLinear(
  aKind: GraphObject['kind'],
  a: number[],
  bKind: GraphObject['kind'],
  b: number[],
): Pt[] {
  const [x1, y1, x2, y2] = a;
  const [x3, y3, x4, y4] = b;
  const dx1 = x2 - x1;
  const dy1 = y2 - y1;
  const dx2 = x4 - x3;
  const dy2 = y4 - y3;
  const first = Math.hypot(dx1, dy1), second = Math.hypot(dx2, dy2);
  if (first <= EPS || second <= EPS) {
    if (first <= EPS && second <= EPS) return Math.hypot(x1 - x3, y1 - y3) <= EPS &&
      aKind !== 'Line' && aKind !== 'Ray' && bKind !== 'Line' && bKind !== 'Ray' ? [[x1, y1]] : [];
    if (second <= EPS) return intersectLinearLinear(bKind, b, aKind, a);
    if (aKind === 'Line' || aKind === 'Ray') return [];
    const px = x1 - x3, py = y1 - y3;
    const onLine = Math.abs(px * dy2 - py * dx2) <= EPS * second;
    return onLine && inLinearBounds(bKind, (px * dx2 + py * dy2) / second ** 2) ? [[x1, y1]] : [];
  }
  const det = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(det) <= EPS * first * second) {
    if (aKind === 'Line' || aKind === 'Ray' || bKind === 'Line' || bKind === 'Ray' ||
      Math.abs((x3 - x1) * dy1 - (y3 - y1) * dx1) > EPS * first) return [];
    const t1 = ((x3 - x1) * dx1 + (y3 - y1) * dy1) / first ** 2;
    const t2 = ((x4 - x1) * dx1 + (y4 - y1) * dy1) / first ** 2;
    const lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(1, Math.max(t1, t2));
    if (Math.abs(hi - lo) <= EPS) return [[x1 + lo * dx1, y1 + lo * dy1]];
    return [];
  }
  const t = ((x3 - x1) * dy2 - (y3 - y1) * dx2) / det;
  const u = ((x3 - x1) * dy1 - (y3 - y1) * dx1) / det;
  if (!inLinearBounds(aKind, t) || !inLinearBounds(bKind, u)) return [];
  return [[x1 + t * dx1, y1 + t * dy1]];
}

function intersectLinearCircle(
  lKind: GraphObject['kind'],
  l: number[],
  c: number[],
): Pt[] {
  const [x1, y1, x2, y2] = l;
  const [cx, cy, r] = c;
  if (r < 0) return [];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fx = x1 - cx;
  const fy = y1 - cy;
  const A = dx * dx + dy * dy;
  if (A < EPS ** 2) return lKind !== 'Line' && lKind !== 'Ray' &&
    Math.abs(Math.hypot(fx, fy) - r) <= EPS ? [[x1, y1]] : [];
  const B = 2 * (fx * dx + fy * dy);
  const C = fx * fx + fy * fy - r * r;
  const disc = B * B - 4 * A * C;
  if (disc < -EPS) return [];
  const pts: Pt[] = [];
  if (Math.abs(disc) <= EPS) {
    const t = -B / (2 * A);
    if (inLinearBounds(lKind, t)) pts.push([x1 + t * dx, y1 + t * dy]);
  } else {
    const s = Math.sqrt(disc);
    for (const t of [(-B - s) / (2 * A), (-B + s) / (2 * A)]) {
      if (inLinearBounds(lKind, t)) pts.push([x1 + t * dx, y1 + t * dy]);
    }
  }
  return pts;
}

function intersectCircleCircle(a: number[], b: number[]): Pt[] {
  const [x0, y0, r0] = a;
  const [x1, y1, r1] = b;
  if (r0 < 0 || r1 < 0) return [];
  if (r0 === 0 || r1 === 0) {
    const d = Math.hypot(x0 - x1, y0 - y1);
    return Math.abs(d - Math.max(r0, r1)) <= EPS ? [r0 === 0 ? [x0, y0] : [x1, y1]] : [];
  }
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = Math.hypot(dx, dy);
  // Concentric / coincident circles
  if (d < EPS) return [];
  if (d > r0 + r1 + EPS || d < Math.abs(r0 - r1) - EPS) return [];
  const aLen = (r0 * r0 - r1 * r1 + d * d) / (2 * d);
  const h2 = r0 * r0 - aLen * aLen;
  const px = x0 + (aLen * dx) / d;
  const py = y0 + (aLen * dy) / d;
  if (h2 <= EPS) return [[px, py]];
  const h = Math.sqrt(h2);
  const rx = (-dy * h) / d;
  const ry = (dx * h) / d;
  return [
    [px + rx, py + ry],
    [px - rx, py - ry],
  ];
}

function bisectRoot(fn: (t: number) => number, lo: number, hi: number): number | null {
  let flo = fn(lo);
  let fhi = fn(hi);
  if (!Number.isFinite(flo) || !Number.isFinite(fhi)) return null;
  if (Math.abs(flo) < 1e-10) return lo;
  if (Math.abs(fhi) < 1e-10) return hi;
  if (flo * fhi > 0) return null;
  let a = lo;
  let b = hi;
  for (let i = 0; i < 48; i++) {
    const mid = 0.5 * (a + b);
    const fmid = fn(mid);
    if (!Number.isFinite(fmid)) return null;
    if (Math.abs(fmid) < 1e-10 || Math.abs(b - a) < 1e-10) {
      // Guard against vertical asymptotes / jump discontinuities
      return Math.abs(fmid) < 1e-3 ? mid : null;
    }
    if (flo * fmid <= 0) {
      b = mid;
      fhi = fmid;
    } else {
      a = mid;
      flo = fmid;
    }
  }
  const mid = 0.5 * (a + b);
  const fmid = fn(mid);
  return Number.isFinite(fmid) && Math.abs(fmid) < 1e-3 ? mid : null;
}

function refineMinima(fn: (t: number) => number, a: number, b: number): number | null {
  const phi = (Math.sqrt(5) - 1) / 2;
  let lo = a;
  let hi = b;
  let x1 = hi - phi * (hi - lo);
  let x2 = lo + phi * (hi - lo);
  let f1 = Math.abs(fn(x1));
  let f2 = Math.abs(fn(x2));
  for (let i = 0; i < 40; i++) {
    if (!Number.isFinite(f1) || !Number.isFinite(f2)) return null;
    if (f1 < f2) {
      hi = x2;
      x2 = x1;
      f2 = f1;
      x1 = hi - phi * (hi - lo);
      f1 = Math.abs(fn(x1));
    } else {
      lo = x1;
      x1 = x2;
      f1 = f2;
      x2 = lo + phi * (hi - lo);
      f2 = Math.abs(fn(x2));
    }
  }
  const mid = 0.5 * (lo + hi);
  const val = Math.abs(fn(mid));
  return Number.isFinite(val) && val < 1e-5 ? mid : null;
}

function signedDistanceToObject(
  obj: GraphObject,
  constants: Record<string, number>,
  customFns: CustomFns,
  objects: GraphObject[],
  xMin: number,
  xMax: number,
): ((x: number, y: number) => number) | null {
  try {
    if (obj.kind === 'Function') {
      const f = compile(
        obj.formula.replace(/^\s*(?:y|[a-zA-Z]\w*\s*\(\s*x\s*\))\s*=/, ''),
        constants,
        'x',
        customFns,
      );
      return (x, y) => y - f(x, 0);
    }
    if (obj.kind === 'Implicit') {
      const sides = obj.formula.split('=');
      if (sides.length !== 2) return null;
      const lhs = compile(sides[0], constants, 'xy', customFns);
      const rhs = compile(sides[1], constants, 'xy', customFns);
      return (x, y) => lhs(x, y) - rhs(x, y);
    }
    if (obj.kind === 'Circle') {
      const [cx, cy, r] = parseCoords(obj.formula, constants, customFns);
      return (x, y) => Math.hypot(x - cx, y - cy) - r;
    }
    if (isLinear(obj.kind)) {
      const coords = resolveLinearCoords(obj, objects, constants, customFns, xMin, xMax);
      if (!coords || coords.length !== 4) return null;
      const [x1, y1, x2, y2] = coords;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < EPS) return null;
      return (x, y) => {
        if (obj.kind !== 'Line') {
          const t = ((x - x1) * dx + (y - y1) * dy) / (len * len);
          if (!inLinearBounds(obj.kind, t)) return NaN;
        }
        return ((x - x1) * dy - (y - y1) * dx) / len;
      };
    }
  } catch {
    return null;
  }
  return null;
}

function getBounds(
  obj: GraphObject,
  constants: Record<string, number>,
  customFns: CustomFns,
  xMin: number,
  xMax: number,
): [number, number] {
  if (obj.domain.trim()) {
    try {
      const b = parseCoords(obj.domain, constants, customFns);
      if (b.length === 2 && b[0] < b[1]) {
        return obj.kind === 'Function' ? [Math.max(b[0], xMin), Math.min(b[1], xMax)] : [b[0], b[1]];
      }
    } catch {
      // fall through
    }
  }
  if (obj.kind === 'Function') return [xMin, xMax];
  return [0, 2 * Math.PI];
}

function solveSampledVsField(
  sample: (t: number) => number[],
  lo: number,
  hi: number,
  field: (x: number, y: number) => number,
): Pt[] {
  if (!(lo < hi)) return [];
  const N = 500;
  const evalDiff = (t: number) => {
    const [x, y] = sample(t);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return NaN;
    return field(x, y);
  };
  const ts: number[] = [];
  const fs: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = lo + ((hi - lo) * i) / N;
    ts.push(t);
    fs.push(evalDiff(t));
  }
  const pts: Pt[] = [];
  for (let i = 0; i < N; i++) {
    const f0 = fs[i];
    const f1 = fs[i + 1];
    // Handle domain boundary roots (e.g. sqrt(x^2 - 9) meeting y = 0 at x = +/-3)
    if (Number.isFinite(f0) !== Number.isFinite(f1)) {
      let tValid = Number.isFinite(f0) ? ts[i] : ts[i + 1];
      let tInvalid = Number.isFinite(f0) ? ts[i + 1] : ts[i];
      for (let k = 0; k < 40; k++) {
        const mid = 0.5 * (tValid + tInvalid);
        if (Number.isFinite(evalDiff(mid))) tValid = mid;
        else tInvalid = mid;
      }
      const edgeVal = evalDiff(tValid);
      if (Number.isFinite(edgeVal) && Math.abs(edgeVal) < 1e-2) {
        const [x, y] = sample(tValid);
        if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
      }
      continue;
    }
    if (!Number.isFinite(f0) || !Number.isFinite(f1)) continue;
    if (f0 * f1 <= 0) {
      const r = bisectRoot(evalDiff, ts[i], ts[i + 1]);
      if (r !== null) {
        const [x, y] = sample(r);
        pts.push([x, y]);
      }
    } else if (i > 0 && i < N - 1) {
      const fp = fs[i - 1];
      if (Number.isFinite(fp) && Math.abs(f0) <= Math.abs(fp) && Math.abs(f0) <= Math.abs(f1)) {
        const r = refineMinima(evalDiff, ts[i - 1], ts[i + 1]);
        if (r !== null) {
          const [x, y] = sample(r);
          pts.push([x, y]);
        }
      }
    }
  }
  return pts;
}

function solveCurveVsField(
  curveObj: GraphObject,
  field: (x: number, y: number) => number,
  constants: Record<string, number>,
  customFns: CustomFns,
  xMin: number,
  xMax: number,
): Pt[] {
  const sample = curve(curveObj, constants, 2, customFns);
  const [lo, hi] = getBounds(curveObj, constants, customFns, xMin, xMax);
  return solveSampledVsField(sample, lo, hi, field);
}

export function resolvePointCoords(
  obj: GraphObject,
  objects: GraphObject[],
  constants: Record<string, number>,
  customFns: CustomFns,
  xMin: number,
  xMax: number,
): Pt | null {
  try {
    if (obj.kind === 'Point' || obj.kind === 'Dependent Point') {
      const a = parseCoords(obj.formula, constants, customFns);
      return a.length >= 2 ? [a[0], a[1]] : null;
    }
    if (obj.kind === 'Midpoint') {
      const parts = obj.formula
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length === 1) {
        const seg = objects.find((item) => item.id === parts[0]);
        if (!seg || !seg.visible || seg.kind !== 'Segment') return null;
        const c = resolveLinearCoords(seg, objects, constants, customFns, xMin, xMax);
        if (!c || c.length < 4) return null;
        return [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2];
      }
      if (parts.length === 2) {
        const pA = objects.find((item) => item.id === parts[0]);
        const pB = objects.find((item) => item.id === parts[1]);
        if (!pA || !pB || !pA.visible || !pB.visible) return null;
        const cA = resolvePointCoords(pA, objects, constants, customFns, xMin, xMax);
        const cB = resolvePointCoords(pB, objects, constants, customFns, xMin, xMax);
        if (!cA || !cB) return null;
        return [(cA[0] + cB[0]) / 2, (cA[1] + cB[1]) / 2];
      }
      return null;
    }
    if (obj.kind === 'Intersection') {
      const [idA, idB, idxStr] = obj.formula.split(';').map((s) => s.trim());
      const objA = objects.find((item) => item.id === idA);
      const objB = objects.find((item) => item.id === idB);
      if (!objA || !objB || !objA.visible || !objB.visible) return null;
      const pts = computeIntersections(objA, objB, constants, customFns, xMin, xMax, objects);
      const idx = idxStr !== undefined && idxStr !== '' ? Number(idxStr) : 0;
      return pts[idx] ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

export function resolveLinearCoords(
  obj: GraphObject,
  objects: GraphObject[],
  constants: Record<string, number>,
  customFns: CustomFns,
  xMin: number,
  xMax: number,
): number[] | null {
  if (obj.kind === 'Segment') {
    const parts = obj.formula.split(';').map((s) => s.trim());
    if (parts.length === 2) {
      const pA = objects.find((item) => item.id === parts[0]);
      const pB = objects.find((item) => item.id === parts[1]);
      if (pA && pB) {
        if (!pA.visible || !pB.visible) return null;
        const cA = resolvePointCoords(pA, objects, constants, customFns, xMin, xMax);
        const cB = resolvePointCoords(pB, objects, constants, customFns, xMin, xMax);
        if (!cA || !cB) return null;
        return [cA[0], cA[1], cB[0], cB[1]];
      }
    }
  }
  return parseCoords(obj.formula, constants, customFns);
}

function solveImplicitImplicit(
  F: (x: number, y: number) => number,
  G: (x: number, y: number) => number,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
): Pt[] {
  const M = 90;
  const dx = (xMax - xMin) / M;
  const dy = (yMax - yMin) / M;
  if (!(dx > 0 && dy > 0)) return [];
  const fGrid = new Float64Array((M + 1) * (M + 1));
  const gGrid = new Float64Array((M + 1) * (M + 1));
  for (let r = 0; r <= M; r++) {
    const y = yMin + r * dy;
    for (let c = 0; c <= M; c++) {
      const x = xMin + c * dx;
      const idx = r * (M + 1) + c;
      fGrid[idx] = F(x, y);
      gGrid[idx] = G(x, y);
    }
  }
  const hasZero = (a: number, b: number, c: number, d: number) => {
    if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(d)) return false;
    const min = Math.min(a, b, c, d);
    const max = Math.max(a, b, c, d);
    return min <= 0 && max >= 0;
  };
  const pts: Pt[] = [];
  const h = 1e-6;
  for (let r = 0; r < M; r++) {
    for (let c = 0; c < M; c++) {
      const i00 = r * (M + 1) + c;
      const i10 = i00 + 1;
      const i01 = i00 + (M + 1);
      const i11 = i01 + 1;
      if (
        !hasZero(fGrid[i00], fGrid[i10], fGrid[i01], fGrid[i11]) ||
        !hasZero(gGrid[i00], gGrid[i10], gGrid[i01], gGrid[i11])
      ) {
        continue;
      }
      const cx0 = xMin + (c + 0.5) * dx;
      const cy0 = yMin + (r + 0.5) * dy;
      let x = cx0;
      let y = cy0;
      for (let it = 0; it < 16; it++) {
        const fv = F(x, y);
        const gv = G(x, y);
        if (!Number.isFinite(fv) || !Number.isFinite(gv)) break;
        if (Math.abs(fv) < 1e-7 && Math.abs(gv) < 1e-7) {
          pts.push([x, y]);
          break;
        }
        const fx = (F(x + h, y) - F(x - h, y)) / (2 * h);
        const fy = (F(x, y + h) - F(x, y - h)) / (2 * h);
        const gx = (G(x + h, y) - G(x - h, y)) / (2 * h);
        const gy = (G(x, y + h) - G(x, y - h)) / (2 * h);
        const det = fx * gy - fy * gx;
        if (!Number.isFinite(det) || Math.abs(det) < 1e-12) break;
        const stepX = (gv * fy - fv * gy) / det;
        const stepY = (fv * gx - gv * fx) / det;
        x += stepX;
        y += stepY;
        if (Math.abs(x - cx0) > dx * 2 || Math.abs(y - cy0) > dy * 2) break;
        if (Math.hypot(stepX, stepY) < 1e-8) {
          if (Math.abs(F(x, y)) < 1e-4 && Math.abs(G(x, y)) < 1e-4) pts.push([x, y]);
          break;
        }
      }
    }
  }
  return pts;
}

export function computeIntersections(
  objA: GraphObject,
  objB: GraphObject,
  constants: Record<string, number>,
  customFns: CustomFns,
  xMin: number,
  xMax: number,
  objects: GraphObject[] = [],
  yMin = xMin,
  yMax = xMax,
): Pt[] {
  if (objA.id === objB.id) return [];
  try {
    if (isLinear(objA.kind) && isLinear(objB.kind)) {
      const a = resolveLinearCoords(objA, objects, constants, customFns, xMin, xMax);
      const b = resolveLinearCoords(objB, objects, constants, customFns, xMin, xMax);
      if (!a || !b || a.length !== 4 || b.length !== 4) return [];
      return dedupeAndSort(intersectLinearLinear(objA.kind, a, objB.kind, b));
    }
    if (isLinear(objA.kind) && objB.kind === 'Circle') {
      const a = resolveLinearCoords(objA, objects, constants, customFns, xMin, xMax);
      const b = parseCoords(objB.formula, constants, customFns);
      if (!a || a.length !== 4 || b.length !== 3) return [];
      return dedupeAndSort(intersectLinearCircle(objA.kind, a, b));
    }
    if (objA.kind === 'Circle' && isLinear(objB.kind)) {
      const a = parseCoords(objA.formula, constants, customFns);
      const b = resolveLinearCoords(objB, objects, constants, customFns, xMin, xMax);
      if (a.length !== 3 || !b || b.length !== 4) return [];
      return dedupeAndSort(intersectLinearCircle(objB.kind, b, a));
    }
    if (objA.kind === 'Circle' && objB.kind === 'Circle') {
      const a = parseCoords(objA.formula, constants, customFns);
      const b = parseCoords(objB.formula, constants, customFns);
      if (a.length !== 3 || b.length !== 3) return [];
      return dedupeAndSort(intersectCircleCircle(a, b));
    }

    const isCurve = (k: GraphObject['kind']) => k === 'Function' || k === 'Polar' || k === 'Parametric';
    if (isCurve(objA.kind)) {
      const fieldB = signedDistanceToObject(objB, constants, customFns, objects, xMin, xMax);
      if (fieldB) return dedupeAndSort(solveCurveVsField(objA, fieldB, constants, customFns, xMin, xMax));
    }
    if (isCurve(objB.kind)) {
      const fieldA = signedDistanceToObject(objA, constants, customFns, objects, xMin, xMax);
      if (fieldA) return dedupeAndSort(solveCurveVsField(objB, fieldA, constants, customFns, xMin, xMax));
    }
    // Support Implicit x Circle / Line / Segment / Vector by parameterizing the linear/circle object
    const paramSample = (obj: GraphObject): { sample: (t: number) => Pt; lo: number; hi: number } | null => {
      if (obj.kind === 'Circle') {
        const [cx, cy, r] = parseCoords(obj.formula, constants, customFns);
        if (r > 0) return { sample: (t) => [cx + r * Math.cos(t), cy + r * Math.sin(t)], lo: 0, hi: 2 * Math.PI };
      }
      if (isLinear(obj.kind)) {
        const c = resolveLinearCoords(obj, objects, constants, customFns, xMin, xMax);
        if (c && c.length === 4) {
          const [x1, y1, x2, y2] = c;
          const dx = x2 - x1;
          const dy = y2 - y1;
          const span = Math.max(10, xMax - xMin);
          const mult = obj.kind === 'Line' || obj.kind === 'Ray' ? span / Math.max(EPS, Math.hypot(dx, dy)) : 0;
          return {
            sample: (t) => [x1 + t * dx, y1 + t * dy],
            lo: obj.kind === 'Line' ? -mult : 0,
            hi: obj.kind === 'Line' ? 1 + mult : 1,
          };
        }
      }
      return null;
    };
    const pA = paramSample(objA);
    if (pA) {
      const fieldB = signedDistanceToObject(objB, constants, customFns, objects, xMin, xMax);
      if (fieldB) return dedupeAndSort(solveSampledVsField(pA.sample, pA.lo, pA.hi, fieldB));
    }
    const pB = paramSample(objB);
    if (pB) {
      const fieldA = signedDistanceToObject(objA, constants, customFns, objects, xMin, xMax);
      if (fieldA) return dedupeAndSort(solveSampledVsField(pB.sample, pB.lo, pB.hi, fieldA));
    }
    if (objA.kind === 'Implicit' && objB.kind === 'Implicit') {
      const fieldA = signedDistanceToObject(objA, constants, customFns, objects, xMin, xMax);
      const fieldB = signedDistanceToObject(objB, constants, customFns, objects, xMin, xMax);
      if (fieldA && fieldB) {
        return dedupeAndSort(solveImplicitImplicit(fieldA, fieldB, xMin, xMax, yMin, yMax));
      }
    }
  } catch {
    return [];
  }
  return [];
}

export function isIntersectable(kind: GraphObject['kind']): boolean {
  return (
    kind === 'Function' ||
    kind === 'Polar' ||
    kind === 'Parametric' ||
    kind === 'Implicit' ||
    kind === 'Line' ||
    kind === 'Ray' ||
    kind === 'Segment' ||
    kind === 'Vector' ||
    kind === 'Circle'
  );
}
