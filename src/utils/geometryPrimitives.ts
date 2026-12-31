export type Point2 = [number, number];
export type LinearKind = 'line' | 'ray' | 'segment' | 'vector';
export type Linear = { kind: LinearKind; a: Point2; b: Point2 };
export type Circle = { kind: 'circle'; center: Point2; radius: number };
export type Polygon = { kind: 'polygon'; points: Point2[] };
export type Curve = { kind: 'curve'; at: (t: number) => Point2; from: number; to: number; unbounded?: boolean; exactLength?: number };
export type Shape =
  | { kind: 'point'; at: Point2 }
  | Linear | Circle | Polygon | Curve
  | { kind: 'paths'; paths: Point2[][]; closed?: boolean; filled?: boolean; area?: number }
  | { kind: 'implicit'; field: (x: number, y: number) => number; equation?: string; shaded?: boolean; strict?: boolean }
  | { kind: 'conic'; center: Point2; axes: [Point2, Point2]; a: number; b: number; conic: 'ellipse' | 'hyperbola' | 'parabola' }
  | { kind: 'result'; value: number | string | boolean; at?: Point2 }
  | { kind: 'group'; shapes: Shape[] };

export const EPS = 1e-9;
export const add = (a: Point2, b: Point2): Point2 => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Point2, b: Point2): Point2 => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: Point2, k: number): Point2 => [a[0] * k, a[1] * k];
export const dot = (a: Point2, b: Point2) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: Point2, b: Point2) => a[0] * b[1] - a[1] * b[0];
export const norm = (a: Point2) => Math.hypot(...a);
export const perpendicular = (a: Point2): Point2 => [-a[1], a[0]];
export const distance = (a: Point2, b: Point2) => norm(sub(a, b));
export const midpoint = (a: Point2, b: Point2) => add(a, mul(sub(b, a), 0.5));
export const finite = (p: Point2) => p.every(Number.isFinite);
export const clamp = (t: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, t));
export const polar = (angle: number): Point2 => [Math.cos(angle), Math.sin(angle)];
export const point = (at: Point2): Shape => ({ kind: 'point', at });
export const circle = (center: Point2, radius: number): Circle => {
  requireGeometry(Number.isFinite(radius) && radius >= 0, 'Radius must be nonnegative.');
  return { kind: 'circle', center, radius };
};
export const polygon = (points: Point2[]): Polygon => ({ kind: 'polygon', points });
export const linear = (kind: LinearKind, a: Point2, b: Point2): Linear => {
  if (kind === 'line' || kind === 'ray') requireGeometry(distance(a, b) > EPS, 'Choose distinct points.');
  return { kind, a, b };
};
export const result = (value: number | string | boolean, at?: Point2): Shape => {
  requireGeometry(typeof value !== 'number' || Number.isFinite(value), 'The result is undefined.');
  return { kind: 'result', value, at };
};
export const pathShape = (at: Curve['at'], from: number, to: number, unbounded = false): Curve =>
  ({ kind: 'curve', at, from, to, unbounded });

export function requireGeometry(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message);
}

export function unit(a: Point2) {
  const length = norm(a);
  requireGeometry(length > EPS, 'A zero-length direction is undefined.');
  return mul(a, 1 / length);
}

export function argument(a: Point2) {
  requireGeometry(norm(a) > EPS, 'A zero-length direction is undefined.');
  return Math.atan2(a[1], a[0]);
}

export function lineParameter(p: Point2, { a, b, kind }: Linear, bounded = true) {
  const d = sub(b, a);
  const length = norm(d);
  if (length <= EPS) return 0;
  const t = dot(sub(p, a), mul(d, 1 / length)) / length;
  if (!bounded || kind === 'line') return t;
  return clamp(t, 0, kind === 'ray' ? Infinity : 1);
}

export const along = ({ a, b }: Linear, t: number) => add(a, mul(sub(b, a), t));
export const project = (p: Point2, line: Linear, bounded = true) => along(line, lineParameter(p, line, bounded));
export const isLinear = (s: Shape): s is Linear =>
  s.kind === 'line' || s.kind === 'ray' || s.kind === 'segment' || s.kind === 'vector';

export function lineIntersection(a: Linear, b: Linear): Point2 | undefined {
  const u = sub(a.b, a.a), v = sub(b.b, b.a), w = sub(b.a, a.a);
  const det = cross(u, v);
  if (Math.abs(det) <= EPS * norm(u) * norm(v)) return;
  const t = cross(w, v) / det, s = cross(w, u) / det;
  const accepts = (l: Linear, n: number) =>
    l.kind === 'line' || (n >= -EPS && (l.kind === 'ray' || n <= 1 + EPS));
  if (accepts(a, t) && accepts(b, s)) return along(a, t);
}

export function circumcircle(a: Point2, b: Point2, c: Point2) {
  const u = sub(b, a), v = sub(c, a);
  const determinant = 2 * cross(u, v);
  requireGeometry(Math.abs(determinant) > EPS * norm(u) * norm(v), 'The points are collinear or coincide.');
  const center = add(a, mul(sub(mul(perpendicular(u), dot(v, v)), mul(perpendicular(v), dot(u, u))), 1 / determinant));
  return circle(center, distance(center, a));
}

export function edges(points: Point2[], closed = true): Linear[] {
  return points.slice(0, closed ? points.length : -1)
    .map((p, i) => linear('segment', p, points[(i + 1) % points.length]));
}

export function signedArea(points: Point2[]) {
  const origin = points[0] ?? [0, 0];
  return edges(points).reduce((sum, { a, b }) => sum + cross(sub(a, origin), sub(b, origin)), 0) / 2;
}

export function containment(p: Point2, ring: Point2[]): 'Inside' | 'Outside' | 'Boundary' {
  let inside = false;
  for (const edge of edges(ring)) {
    const { a, b } = edge;
    if (distance(p, project(p, edge)) <= EPS) return 'Boundary';
    if ((a[1] > p[1]) !== (b[1] > p[1]) &&
        p[0] < a[0] + (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1])) inside = !inside;
  }
  return inside ? 'Inside' : 'Outside';
}

export function convexHull(points: Point2[]) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .filter((p, i, list) => !i || distance(p, list[i - 1]) > EPS);
  if (sorted.length < 2) return sorted;
  function half(list: Point2[]) {
    const chain: Point2[] = [];
    for (const p of list) {
      while (chain.length > 1 && cross(sub(chain.at(-1)!, chain.at(-2)!), sub(p, chain.at(-1)!)) <= 0)
        chain.pop();
      chain.push(p);
    }
    return chain.slice(0, -1);
  }
  return [...half(sorted), ...half(sorted.reverse())];
}

export function sampleCurve(curve: Curve, count = 256): Point2[][] {
  const paths: Point2[][] = [];
  let path: Point2[] = [];
  for (let i = 0; i <= count; i++) {
    const t = curve.from + (curve.to - curve.from) * i / count;
    const p = curve.at(t);
    const previous = path.at(-1);
    const mid = previous && curve.at(t - (curve.to - curve.from) / (2 * count));
    if (!finite(p) || (mid && (!finite(mid) || distance(mid, midpoint(previous!, p)) > Math.max(0.002, distance(previous!, p) * 0.6)))) {
      if (path.length) paths.push(path);
      path = [];
    }
    if (finite(p)) path.push(p);
  }
  if (path.length) paths.push(path);
  return paths;
}
