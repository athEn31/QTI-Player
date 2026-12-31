import { compile } from './graphMath.ts';
import {
  EPS, add, along, argument, circle, circumcircle, clamp, containment, convexHull, cross, distance,
  dot, edges, finite, isLinear, lineIntersection, linear, lineParameter, midpoint, mul, norm, pathShape,
  perpendicular, point, polar, polygon, project, requireGeometry, result, sampleCurve, signedArea, sub, unit,
  type Circle, type Curve, type Linear, type Point2, type Polygon, type Shape,
} from './geometryPrimitives.ts';

type Input = 'point' | 'line' | 'segment' | 'vector' | 'circle' | 'polygon' | 'curve' | 'path' | 'region' | 'conic' | 'object';
type Parameter = [label: string, initial: string];
export type Tool = {
  category: string;
  inputs: Input[];
  more?: Input;
  parameters: Parameter[];
  calculate: (input: Shape[], numbers: number[], expressions: string[], constants: Record<string, number>) => Shape;
};
export const tools: Record<string, Tool> = Object.create(null);
function register(category: string, name: string, inputs: Input[], calculate: Tool['calculate'], parameters: Parameter[] = [], more?: Input) {
  tools[name] = { category, inputs, parameters, calculate, more };
}
const group = (shapes: Shape[]): Shape => ({ kind: 'group', shapes });
const paths = (paths: Point2[][], closed = false, filled = false): Shape => ({ kind: 'paths', paths, closed, filled });
const points = (shapes: Shape[]) => shapes.map((s) => (s as { at: Point2 }).at);
const line = (s: Shape) => s as Linear;
const disk = (s: Shape) => s as Circle;
const ring = (s: Shape) => (s as Polygon).points;
const direction = (s: Shape) => sub(line(s).b, line(s).a);
const tau = 2 * Math.PI;
const degrees = (angle: number) => angle * 180 / Math.PI;
const radians = (angle: number) => angle * Math.PI / 180;
const wrap = (angle: number) => ((angle % tau) + tau) % tau;
const near = (a: number, b: number) => Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b));
const count = (n: number, minimum: number, maximum = 128) => {
  requireGeometry(Number.isInteger(n) && n >= minimum && n <= maximum, 'Enter an integer from ' + minimum + ' to ' + maximum + '.');
  return n;
};
const outline = (s: Shape): Point2[][] => {
  if (s.kind === 'polygon') return [[...s.points, s.points[0]]];
  if (s.kind === 'circle') return sampleCurve(circular(s));
  if (s.kind === 'curve') return sampleCurve(s);
  if (isLinear(s)) return [[s.a, s.b]];
  if (s.kind === 'paths') return s.closed ? s.paths.filter((p) => p.length).map((p) => [...p, p[0]]) : s.paths;
  if (s.kind === 'conic') return conicCurves(s).flatMap((c) => sampleCurve(c));
  if (s.kind === 'group') return s.shapes.flatMap(outline);
  return [];
};
const circular = (c: Circle, start = 0, sweep = tau): Curve => ({
  ...pathShape((t) => add(c.center, mul(polar(t), c.radius)), start, start + sweep),
  exactLength: c.radius * Math.abs(sweep),
});
const pointInputs: Input[] = ['point', 'point', 'point'];

export function accepts(input: Input, s: Shape): boolean {
  switch (input) {
    case 'object': return true;
    case 'line': return isLinear(s);
    case 'curve': return ['curve', 'circle'].includes(s.kind);
    case 'path': return isLinear(s) || ['curve', 'circle', 'polygon', 'paths', 'conic'].includes(s.kind);
    case 'region': return ['circle', 'polygon'].includes(s.kind) || (s.kind === 'paths' && !!s.filled);
    default: return s.kind === input;
  }
}

export function closest(p: Point2, s: Shape): Point2 {
  if (isLinear(s)) return project(p, s);
  if (s.kind === 'circle') {
    const direction = sub(p, s.center);
    return add(s.center, mul(norm(direction) > EPS ? unit(direction) : [1, 0], s.radius));
  }
  if (s.kind === 'curve') {
    const q = s.at(pathParameter(s, p));
    requireGeometry(finite(q), 'The path has no defined points in its domain.');
    return q;
  }
  let best: Point2 | undefined, bestDistance = Infinity;
  for (const path of outline(s)) for (const edge of edges(path, false)) {
    const q = project(p, edge), d = distance(p, q);
    if (d < bestDistance) {
      best = q;
      bestDistance = d;
    }
  }
  requireGeometry(best, 'The path has no defined points in its domain.');
  return best;
}

function inside(p: Point2, s: Shape) {
  if (s.kind === 'circle') {
    const d = distance(p, s.center);
    return near(d, s.radius) ? 'Boundary' : d < s.radius ? 'Inside' : 'Outside';
  }
  if (s.kind === 'polygon') nondegeneratePolygon(s.points);
  const rings = s.kind === 'polygon' ? [s.points] : s.kind === 'paths' ? s.paths : [];
  let inside = false;
  for (const vertices of rings) {
    const state = containment(p, vertices);
    if (state === 'Boundary') return state;
    if (state === 'Inside') inside = !inside;
  }
  return inside ? 'Inside' : 'Outside';
}

register('Points', 'Coordinate point', [], (_, [x, y]) => point([x, y]), [['X', '0'], ['Y', '0']]);
register('Points', 'Dependent point', [], (_, [x, y]) => point([x, y]), [['X expression', 'a'], ['Y expression', 'a^2']]);
register('Points', 'Point on object', ['path'], ([s], [p]) => point(pathPoint(s, p)), [['Path parameter (circle in radians)', '0.5']]);
register('Points', 'Point in region', ['region'], ([s], [x, y]) => {
  if (s.kind === 'circle') return point(add(s.center, mul([x, y], s.radius / Math.max(1, Math.hypot(x, y)))));
  const p: Point2 = [x, y];
  return point(inside(p, s) !== 'Outside' ? p : closest(p, s));
}, [['X (relative for circles)', '0'], ['Y (relative for circles)', '0']]);
register('Points', 'Closest point', ['point', 'path'], ([p, s]) => point(closest(points([p])[0], s)));
register('Points', 'Projection', ['point', 'path'], ([p, s]) => point(closest(points([p])[0], s)));
register('Points', 'Center', ['object'], ([s]) => {
  requireGeometry(s.kind === 'circle' || (s.kind === 'conic' && s.conic !== 'parabola'), 'Select an object with a unique center.');
  return point(s.center);
});

export function pathParameter(s: Shape, p: Point2): number {
  if (isLinear(s)) return lineParameter(p, s);
  if (s.kind === 'circle') return Math.atan2(p[1] - s.center[1], p[0] - s.center[0]);
  if (s.kind === 'curve') {
    let best = s.from, distanceToPath = Infinity;
    for (let i = 0; i <= 512; i++) {
      const t = s.from + (s.to - s.from) * i / 512;
      const d = distance(p, s.at(t));
      if (d < distanceToPath) {
        best = t;
        distanceToPath = d;
      }
    }
    const step = Math.abs(s.to - s.from) / 512;
    let lo = Math.max(Math.min(s.from, s.to), best - step);
    let hi = Math.min(Math.max(s.from, s.to), best + step);
    for (let i = 0; i < 28; i++) {
      const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3;
      const da = distance(p, s.at(a)), db = distance(p, s.at(b));
      if (!Number.isFinite(db) || (Number.isFinite(da) && da <= db)) hi = b;
      else lo = a;
    }
    const refined = (lo + hi) / 2;
    return distance(p, s.at(refined)) < distanceToPath ? refined : best;
  }
  let best = 0, d = Infinity, index = 0;
  for (const path of outline(s)) for (const edge of edges(path, false)) {
    const t = lineParameter(p, edge);
    const separation = distance(p, along(edge, t));
    if (separation < d) {
      best = index + t;
      d = separation;
    }
    index++;
  }
  return best;
}
export function pathPoint(s: Shape, t: number): Point2 {
  if (isLinear(s)) return along(s, s.kind === 'line' ? t : clamp(t, 0, s.kind === 'ray' ? Infinity : 1));
  if (s.kind === 'circle') return circular(s).at(t);
  if (s.kind === 'curve') return s.at(s.unbounded ? t : clamp(t, Math.min(s.from, s.to), Math.max(s.from, s.to)));
  const segments = outline(s).flatMap((p) => edges(p, false));
  requireGeometry(segments.length, 'The path has no defined segments.');
  const index = clamp(Math.floor(t), 0, segments.length - 1);
  return along(segments[index], clamp(t - index, 0, 1));
}

for (const [name, kind] of [['Line through two points', 'line'], ['Ray', 'ray']] as const)
  register('Lines', name, ['point', 'point'], (s) => linear(kind, ...pair(s)));
function pair(s: Shape[]): [Point2, Point2] {
  const [a, b] = points(s);
  return [a, b];
}
register('Lines', 'Line from equation', [], (_, _n, [equation], c) => {
  const f = equationField(equation, c);
  const k = f(0, 0), a = f(1, 0) - k, b = f(0, 1) - k;
  requireGeometry([[2, 0], [0, 2], [1, 1], [-2, 3], [-0.7, -1.3]].every(([x, y]) => near(f(x, y), a*x + b*y + k)),
    'Enter a linear equation in x and y.');
  const n = unit([a, b]), base = mul(n, -k / Math.hypot(a, b));
  return linear('line', base, add(base, perpendicular(n)));
}, [['Equation', 'x + 2*y = 1']]);
register('Lines', 'Segment with fixed length', ['point'], (s, [length, angle]) => {
  requireGeometry(length >= 0, 'Length must be nonnegative.');
  const [a] = points(s);
  return linear('segment', a, add(a, mul(polar(radians(angle)), length)));
}, [['Length', '2'], ['Direction in degrees', '0']]);
register('Lines', 'Polyline', ['point', 'point'], (s) => paths([points(s)]), [], 'point');
for (const [name, normal] of [['Parallel line', false], ['Perpendicular line', true]] as const)
  register('Lines', name, ['point', 'line'], ([p, s]) => {
    const [a] = points([p]), u = unit(direction(s));
    return linear('line', a, add(a, normal ? perpendicular(u) : u));
  });
register('Lines', 'Perpendicular bisector', ['point', 'point'], (s) => {
  const [a, b] = pair(s), m = midpoint(a, b);
  return linear('line', m, add(m, perpendicular(unit(sub(b, a)))));
});
register('Lines', 'Angle bisector', pointInputs, (s, [external]) => {
  const [a, b, c] = points(s);
  const u = unit(sub(a, b)), v = unit(sub(c, b));
  const d = external ? sub(u, v) : add(u, v);
  return linear('line', b, add(b, norm(d) > EPS ? unit(d) : perpendicular(u)));
}, [['External (0 or 1)', '0']]);
register('Lines', 'Best-fit line', ['point', 'point'], (s) => {
  const ps = points(s), m = mul(ps.reduce(add, [0, 0]), 1 / ps.length);
  const change = ps.map((p) => sub(p, m));
  const variance = change.reduce((sum, p) => sum + p[0] ** 2, 0);
  requireGeometry(variance > EPS ** 2, 'The x-coordinates must vary.');
  const slope = change.reduce((sum, p) => sum + p[0] * p[1], 0) / variance;
  return linear('line', m, add(m, unit([1, slope])));
}, [], 'point');
function differential(c: Curve, t: number) {
  const h = 1e-4 * Math.max(1, Math.abs(t));
  const a = c.at(t - h), p = c.at(t), b = c.at(t + h);
  const first = mul(sub(b, a), 1 / (2 * h));
  const second = mul(add(sub(a, p), sub(b, p)), 1 / h ** 2);
  requireGeometry(finite(p) && finite(first) && finite(second) && norm(first) > EPS, 'The curve has no regular tangent here.');
  return { p, first, second, curvature: cross(first, second) / norm(first) ** 3 };
}
const asCurve = (s: Shape) => s.kind === 'circle' ? circular(s) : s as Curve;
register('Lines', 'Tangent', ['curve', 'point'], ([s, p]) => {
  const [q] = points([p]);
  if (s.kind === 'circle') {
    const d = sub(q, s.center), length = norm(d);
    requireGeometry(s.radius > EPS && length >= s.radius - EPS, 'The point must lie on or outside the circle.');
    const angle = Math.acos(clamp(s.radius / length, -1, 1)), base = argument(d);
    return group((angle > EPS ? [base + angle, base - angle] : [base]).map((theta) => {
      const contact = circular(s).at(theta);
      return linear('line', contact, add(contact, perpendicular(polar(theta))));
    }));
  }
  const c = asCurve(s), t = pathParameter(c, q), { p: foot, first } = differential(c, t);
  requireGeometry(distance(foot, q) < Math.max(0.002, distance(c.at(c.from), c.at(c.to)) / 150), 'Select a point on the curve.');
  return linear('line', q, add(q, unit(first)));
});
register('Lines', 'Normal', ['curve'], ([s], [t]) => {
  const { p, first } = differential(asCurve(s), t);
  return linear('line', p, add(p, perpendicular(unit(first))));
}, [['Curve parameter', '0']]);
register('Lines', 'Common tangent', ['circle', 'circle'], ([sa, sb]) => {
  const a = disk(sa), b = disk(sb), delta = sub(b.center, a.center), d = norm(delta);
  requireGeometry(d > EPS, near(a.radius, b.radius) ? 'Identical circles have infinitely many common tangents.' : 'Concentric circles have no common tangent.');
  const lines: Linear[] = [];
  for (const sign of [1, -1]) {
    const cosine = (a.radius - sign * b.radius) / d;
    if (Math.abs(cosine) > 1 + EPS) continue;
    const angle = Math.acos(clamp(cosine, -1, 1));
    for (const offset of angle < EPS || near(angle, Math.PI) ? [angle] : [angle, -angle]) {
      const u = polar(argument(delta) + offset), p = add(a.center, mul(u, a.radius));
      lines.push(linear('line', p, add(p, perpendicular(u))));
    }
  }
  requireGeometry(lines.length, 'The circles have no common tangents.');
  return group(lines);
});
register('Lines', 'Polar line', ['point', 'object'], ([p, s]) => {
  requireGeometry(s.kind === 'circle' || (s.kind === 'conic' && s.conic !== 'parabola'), 'Select a circle, ellipse, or hyperbola.');
  const [q] = points([p]);
  const delta = sub(q, s.center);
  const n = s.kind === 'circle' ? mul(delta, 1 / s.radius ** 2) : add(
    mul(s.axes[0], dot(delta, s.axes[0]) / s.a ** 2),
    mul(s.axes[1], dot(delta, s.axes[1]) / s.b ** 2 * (s.conic === 'hyperbola' ? -1 : 1)));
  const u = unit(n), a = add(s.center, mul(u, 1 / norm(n)));
  return linear('line', a, add(a, perpendicular(u)));
});

function triangle(s: Shape[]) {
  const [a, b, c] = points(s);
  return { a, b, c, vertices: [a, b, c], sides: [linear('segment', b, c), linear('segment', c, a), linear('segment', a, b)] };
}
function triangleIndex(n: number) { return count(n, 1, 3) - 1; }
const vertex: Parameter[] = [['Vertex (1, 2, or 3)', '1']];
function foot(p: Point2, s: Linear) { unit(sub(s.b, s.a)); return project(p, s, false); }
function inscribed(s: Shape[], index = -1) {
  const { vertices, sides } = triangle(s);
  const area = Math.abs(signedArea(vertices));
  requireGeometry(area > EPS, 'The triangle is degenerate.');
  const weights = sides.map(({ a, b }, i) => distance(a, b) * (i === index ? -1 : 1));
  const total = weights.reduce((a, b) => a + b);
  const center = mul(vertices.map((p, i) => mul(p, weights[i])).reduce(add), 1 / total);
  return circle(center, 2 * area / total);
}
function orthocenter(s: Shape[]) {
  const p = points(s), center = circumcircle(p[0], p[1], p[2]).center;
  return add(center, p.map((q) => sub(q, center)).reduce(add));
}
register('Triangles', 'Triangle', pointInputs, (s) => polygon(points(s)));
for (const name of ['Median', 'Altitude', 'Foot of altitude']) register('Triangles', name, pointInputs, (s, [n]) => {
  const { vertices, sides } = triangle(s);
  const i = triangleIndex(n), p = vertices[i], side = sides[i];
  const end = name === 'Median' ? midpoint(side.a, side.b) : foot(p, side);
  return name === 'Foot of altitude' ? point(end) : linear('segment', p, end);
}, vertex);
register('Triangles', 'Centroid', pointInputs, (s) => point(mul(points(s).reduce(add), 1 / 3)));
register('Triangles', 'Circumcenter', pointInputs, (s) => {
  const { a, b, c } = triangle(s); return point(circumcircle(a, b, c).center);
});
register('Triangles', 'Circumcircle', pointInputs, (s) => {
  const { a, b, c } = triangle(s); return circumcircle(a, b, c);
});
register('Triangles', 'Incenter', pointInputs, (s) => point(inscribed(s).center));
register('Triangles', 'Incircle', pointInputs, (s) => inscribed(s));
register('Triangles', 'Excenter', pointInputs, (s, [n]) => point(inscribed(s, triangleIndex(n)).center), vertex);
register('Triangles', 'Excircle', pointInputs, (s, [n]) => inscribed(s, triangleIndex(n)), vertex);
register('Triangles', 'Orthocenter', pointInputs, (s) => point(orthocenter(s)));
register('Triangles', 'Euler line', pointInputs, (s) => {
  const { a, b, c } = triangle(s); return linear('line', circumcircle(a, b, c).center, orthocenter(s));
});
register('Triangles', 'Nine-point circle', pointInputs, (s) => {
  const { a, b, c } = triangle(s), outer = circumcircle(a, b, c);
  return circle(midpoint(outer.center, orthocenter(s)), outer.radius / 2);
});
register('Triangles', 'Medial triangle', pointInputs, (s) => polygon(triangle(s).sides.map(({ a, b }) => midpoint(a, b))));
register('Triangles', 'Orthic triangle', pointInputs, (s) => {
  const { vertices, sides } = triangle(s);
  return polygon(sides.map((side, i) => foot(vertices[i], side)));
});
register('Triangles', 'Pedal triangle', [...pointInputs, 'point'], (s) => polygon(triangle(s).sides.map((side) => foot(points(s)[3], side))));
register('Triangles', 'Simson line', [...pointInputs, 'point'], (s) => {
  const { a, b, c, sides } = triangle(s), p = points(s)[3], outer = circumcircle(a, b, c);
  requireGeometry(near(distance(p, outer.center), outer.radius), 'The fourth point must lie on the circumcircle.');
  const feet = sides.map((side) => foot(p, side));
  const [start, end] = feet.flatMap((a, i) => feet.slice(i + 1).map((b) => [a, b]))
    .sort(([a, b], [c, d]) => distance(c, d) - distance(a, b))[0];
  return linear('line', start, end);
});

export function equationField(equation: string, constants: Record<string, number>) {
  const parts = equation.split('=');
  requireGeometry(parts.length <= 2 && !/[<>]/.test(equation), 'Enter an equation in x and y.');
  const a = compile(parts[0], constants, 'xy'), b = compile(parts[1] ?? '0', constants, 'xy');
  return (x: number, y: number) => a(x, y) - b(x, y);
}

register('Circles & conics', 'Circle by center and point', ['point', 'point'], (s) => {
  const [a, b] = pair(s); return circle(a, distance(a, b));
});
register('Circles & conics', 'Circle by center and radius', ['point'], (s, [r]) => circle(points(s)[0], r), [['Radius', '2']]);
register('Circles & conics', 'Circle by diameter', ['point', 'point'], (s) => {
  const [a, b] = pair(s); return circle(midpoint(a, b), distance(a, b) / 2);
});
function arcGeometry(s: Shape[], [direction]: number[]) {
  const [a, b, c] = points(s), r = distance(a, b), start = argument(sub(b, a));
  requireGeometry(near(distance(a, c), r), 'Start and end must have equal radii.');
  const delta = wrap(argument(sub(c, a)) - start);
  const sweep = direction < 0 ? (delta ? delta - tau : -tau) : direction > 1 && near(delta, 0) ? tau : delta;
  return { circle: circle(a, r), start, sweep };
}
register('Circles & conics', 'Semicircle', ['point', 'point'], (s, [direction]) => {
  const [a, b] = pair(s), center = midpoint(a, b);
  return circular(circle(center, distance(a, b) / 2), argument(sub(a, center)), direction < 0 ? -Math.PI : Math.PI);
}, [['Direction (+1 or −1)', '1']]);
for (const name of ['Circular arc', 'Circular sector', 'Circular segment']) register('Circles & conics', name, pointInputs, (s, n) => {
  const arc = arcGeometry(s, n), curve = circular(arc.circle, arc.start, arc.sweep);
  if (name === 'Circular arc') return curve;
  const boundary = sampleCurve(curve, 180)[0];
  if (name === 'Circular sector') boundary.push(arc.circle.center);
  const sweep = Math.abs(arc.sweep), area = arc.circle.radius ** 2 * (sweep - (name === 'Circular segment' ? Math.sin(sweep) : 0)) / 2;
  return { kind: 'paths', paths: [boundary], closed: true, filled: true, area };
}, [['Direction (1 CCW, -1 CW, 2 full at same endpoint)', '1']]);
register('Circles & conics', 'Arc by sweep angle', ['point', 'point'], (s, [angle]) => {
  const [a, b] = pair(s);
  return circular(circle(a, distance(a, b)), argument(sub(b, a)), radians(angle));
}, [['Sweep in degrees', '90']]);
register('Circles & conics', 'Arc through three points', pointInputs, (s) => {
  const [a, b, c] = points(s), outer = circumcircle(a, b, c);
  const start = argument(sub(a, outer.center));
  const mid = wrap(argument(sub(b, outer.center)) - start);
  const end = wrap(argument(sub(c, outer.center)) - start);
  return circular(outer, start, mid < end ? end : end - tau);
});
register('Circles & conics', 'Chord', ['circle', 'point', 'point'], ([s, ...p]) => {
  const [a, b] = pair(p), { center, radius } = disk(s);
  requireGeometry(near(distance(a, center), radius) && near(distance(b, center), radius), 'Choose points on the circle.');
  return linear('segment', a, b);
});
register('Circles & conics', 'Diameter', ['circle'], ([s], [angle]) => {
  const { center, radius } = disk(s), v = mul(polar(radians(angle)), radius);
  return linear('segment', sub(center, v), add(center, v));
}, [['Direction in degrees', '0']]);
function radical(a: Circle, b: Circle) {
  const d = sub(b.center, a.center), length = norm(d), u = unit(d);
  const p = add(a.center, mul(u, (length ** 2 + a.radius ** 2 - b.radius ** 2) / (2 * length)));
  return linear('line', p, add(p, perpendicular(u)));
}
register('Circles & conics', 'Radical axis', ['circle', 'circle'], ([a, b]) => radical(disk(a), disk(b)));
register('Circles & conics', 'Radical center', ['circle', 'circle', 'circle'], ([a, b, c]) => {
  const p = lineIntersection(radical(disk(a), disk(b)), radical(disk(a), disk(c)));
  requireGeometry(p, 'The radical axes have no unique intersection.');
  return point(p);
});

type Conic = Extract<Shape, { kind: 'conic' }>;
function conic(conic: Conic['conic'], center: Point2, u: Point2, a: number, b: number): Conic {
  requireGeometry(a > EPS && b > EPS, 'Conic parameters must be positive.');
  return { kind: 'conic', conic, center, axes: [u, perpendicular(u)], a, b };
}
export function conicCurves(s: Conic, span = 32): Curve[] {
  const { center, axes: [u, v], a, b } = s;
  const world = (x: number, y: number) => add(center, add(mul(u, x), mul(v, y)));
  if (s.conic === 'ellipse') return [pathShape((t) => world(a * Math.cos(t), b * Math.sin(t)), 0, tau)];
  if (s.conic === 'parabola') return [pathShape((t) => world(t * t / (4 * a), t), -span, span, true)];
  const limit = Math.asinh(span / Math.min(a, b) + 1);
  return [-1, 1].map((sign) => pathShape((t) => world(sign * a * Math.cosh(t), b * Math.sinh(t)), -limit, limit, true));
}
for (const name of ['Ellipse', 'Hyperbola'] as const) {
  const kind = name === 'Ellipse' ? 'ellipse' : 'hyperbola';
  register('Circles & conics', name, pointInputs, (s) => {
    const [f, g, p] = points(s), center = midpoint(f, g), c = distance(f, g) / 2;
    const a = (kind === 'ellipse' ? distance(p, f) + distance(p, g) : Math.abs(distance(p, f) - distance(p, g))) / 2;
    return conic(kind, center, c > EPS ? unit(sub(g, f)) : [1, 0], a, Math.sqrt(kind === 'ellipse' ? a*a - c*c : c*c - a*a));
  });
  register('Circles & conics', name + ' by axes', ['point'], (s, [a, b, angle]) => {
    const swap = kind === 'ellipse' && b > a;
    return conic(kind, points(s)[0], polar(radians(angle) + (swap ? Math.PI / 2 : 0)), swap ? b : a, swap ? a : b);
  }, [['Semi-axis a', '3'], ['Semi-axis b', '2'], ['Direction in degrees', '0']]);
}
register('Circles & conics', 'Parabola', ['point', 'line'], ([p, d]) => {
  const [f] = points([p]), projection = foot(f, line(d)), v = sub(f, projection), a = norm(v) / 2;
  return conic('parabola', midpoint(f, projection), unit(v), a, 1);
});
function eccentricity(s: Conic) {
  return s.conic === 'parabola' ? 1 : Math.sqrt(Math.max(0, 1 + (s.conic === 'ellipse' ? -1 : 1) * (s.b / s.a) ** 2));
}
register('Circles & conics', 'Foci', ['object'], ([s]) => {
  if (s.kind === 'circle') return point(s.center);
  requireGeometry(s.kind === 'conic', 'Select a supported conic.');
  const delta = mul(s.axes[0], s.a * eccentricity(s));
  return norm(delta) < EPS || s.conic === 'parabola' ? point(add(s.center, delta)) : group([point(add(s.center, delta)), point(sub(s.center, delta))]);
});
register('Circles & conics', 'Eccentricity', ['object'], ([s]) => {
  requireGeometry(s.kind === 'circle' || s.kind === 'conic', 'Select a supported conic.');
  return result(s.kind === 'circle' ? 0 : eccentricity(s), s.center);
});
register('Circles & conics', 'Directrix', ['conic'], ([s]) => {
  const c = s as Conic, e = eccentricity(c);
  requireGeometry(e > EPS, 'A circle has no finite directrix.');
  return group((c.conic === 'parabola' ? [-1] : [-1, 1]).map((sign) => {
    const p = add(c.center, mul(c.axes[0], sign * c.a / e));
    return linear('line', p, add(p, c.axes[1]));
  }));
});
register('Circles & conics', 'Asymptote', ['conic'], ([s]) => {
  const c = s as Conic;
  requireGeometry(c.conic === 'hyperbola', 'Select a hyperbola.');
  return group([-1, 1].map((sign) => linear('line', c.center, add(c.center, add(mul(c.axes[0], c.a), mul(c.axes[1], sign * c.b))))));
});


// Fit Ax² + Bxy + Cy² + Dx + Ey + F = 0 from five normalized rows.
function fittedConic(ps: Point2[]) {
  const origin = mul(ps.reduce(add), 1 / ps.length);
  const scale = Math.max(...ps.map((p) => distance(p, origin)));
  requireGeometry(scale > EPS, 'Choose five independent points.');
  const rows = ps.map((p) => {
    const [x, y] = mul(sub(p, origin), 1 / scale);
    return [x*x, x*y, y*y, x, y, 1];
  });
  const pivots: number[] = [];
  for (let col = 0; col < 6 && pivots.length < 5; col++) {
    const i = pivots.length;
    let best = i;
    for (let j = i + 1; j < 5; j++) if (Math.abs(rows[j][col]) > Math.abs(rows[best][col])) best = j;
    if (Math.abs(rows[best][col]) < EPS) continue;
    [rows[i], rows[best]] = [rows[best], rows[i]];
    rows[i] = rows[i].map((n) => n / rows[i][col]);
    for (let j = 0; j < 5; j++) if (j !== i) rows[j] = rows[j].map((n, k) => n - rows[j][col] * rows[i][k]);
    pivots.push(col);
  }
  requireGeometry(pivots.length === 5, 'The five points do not specify a unique conic.');
  const free = [0, 1, 2, 3, 4, 5].find((i) => !pivots.includes(i))!;
  const coeff = Array(6).fill(0) as number[];
  coeff[free] = 1;
  pivots.forEach((p, i) => { coeff[p] = -rows[i][free]; });
  return classifyConic(coeff, origin, scale);
}
function classifyConic(coeff: number[], origin: Point2 = [0, 0], scale = 1): Shape {
  const max = Math.max(...coeff.map(Math.abs));
  requireGeometry(max > 0, 'The equation describes the entire plane.');
  const [a, b, c, d, e, f] = coeff.map((v) => v / max);
  const angle = Math.atan2(b, a - c) / 2, u = polar(angle), v = perpendicular(u);
  const qa = a*u[0]**2 + b*u[0]*u[1] + c*u[1]**2;
  const qb = a*v[0]**2 + b*v[0]*v[1] + c*v[1]**2;
  const linearPart: Point2 = [d, e];
  const du = dot(linearPart, u), dv = dot(linearPart, v);
  const world = (x: number, y: number) => add(origin, mul(add(mul(u, x), mul(v, y)), scale));
  if (Math.abs(qa) > EPS && Math.abs(qb) > EPS) {
    const x = -du / (2 * qa), y = -dv / (2 * qb);
    const k = f + (du*x + dv*y) / 2, center = world(x, y);
    if (near(k, 0)) {
      if (qa * qb > 0) return point(center);
      const slope = Math.sqrt(-qa / qb);
      return group([-1, 1].map((sign) => linear('line', center, world(x + 1, y + sign*slope))));
    }
    const a2 = -k / qa, b2 = -k / qb;
    requireGeometry(a2 > 0 || b2 > 0, 'The conic has no real points.');
    const axis = a2 > b2 ? u : v;
    return conic(a2 * b2 > 0 ? 'ellipse' : 'hyperbola', center, axis,
      scale * Math.sqrt(Math.max(a2, b2)), scale * Math.sqrt(Math.abs(Math.min(a2, b2))));
  }
  const field = (x: number, y: number) => {
    x = (x - origin[0]) / scale;
    y = (y - origin[1]) / scale;
    return a*x*x + b*x*y + c*y*y + d*x + e*y + f;
  };
  if (Math.abs(qa) <= EPS && Math.abs(qb) <= EPS) {
    const n = unit(linearPart), p = add(origin, mul(n, -f * scale / norm(linearPart)));
    return linear('line', p, add(p, perpendicular(n)));
  }
  const first = Math.abs(qa) > EPS, q = first ? qa : qb, m = first ? du : dv, n = first ? dv : du;
  const x = -m / (2 * q), k = f + m*x / 2;
  if (Math.abs(n) > EPS) {
    const y = -k / n, p = -n / (4 * q);
    return conic('parabola', first ? world(x, y) : world(y, x), mul(first ? v : u, Math.sign(p)), Math.abs(p) * scale, 1);
  }
  const offset = -k / q;
  requireGeometry(offset >= -EPS, 'The conic has no real points.');
  if (offset <= EPS) {
    const p = first ? world(x, 0) : world(0, x);
    return linear('line', p, add(p, first ? v : u));
  }
  return { kind: 'implicit', field };
}
register('Circles & conics', 'General conic', [], (_, coefficients) => classifyConic(coefficients),
  ['A (x²)', 'B (xy)', 'C (y²)', 'D (x)', 'E (y)', 'F'].map((label, i) => [label, ['1', '0', '1', '0', '0', '-4'][i]]));
register('Circles & conics', 'Conic through five points', [...pointInputs, 'point', 'point'], (s) => fittedConic(points(s)));

function nondegeneratePolygon(p: Point2[]) {
  requireGeometry(p.length >= 3 && Math.abs(signedArea(p)) > EPS, 'The polygon has zero area.');
  const boundary = edges(p);
  for (let i = 0; i < boundary.length; i++) for (let j = i + 2; j < boundary.length; j++) {
    if (i === 0 && j === p.length - 1) continue;
    const a = boundary[i], b = boundary[j];
    requireGeometry(!lineIntersection(a, b) &&
      ![a.a, a.b].some((q) => distance(q, project(q, b)) <= EPS) &&
      ![b.a, b.b].some((q) => distance(q, project(q, a)) <= EPS), 'The polygon crosses or touches itself.');
  }
}
function centroid(p: Point2[]) {
  nondegeneratePolygon(p);
  const o = p[0], local = p.map((q) => sub(q, o));
  const weight = edges(local).reduce((sum, { a, b }) => add(sum, mul(add(a, b), cross(a, b))), [0, 0] as Point2);
  return add(o, mul(weight, 1 / (6 * signedArea(local))));
}
function regular(a: Point2, b: Point2, n: number) {
  count(n, 3);
  const u = sub(b, a);
  unit(u);
  const center = add(midpoint(a, b), mul(perpendicular(u), 0.5 / Math.tan(Math.PI / n)));
  const r = distance(a, center), angle = argument(sub(a, center));
  return Array.from({ length: n }, (_, i) => add(center, mul(polar(angle + tau * i / n), r)));
}
register('Polygons', 'Polygon', pointInputs, (s) => polygon(points(s)), [], 'point');
register('Polygons', 'Regular polygon', ['point', 'point'], (s, [n]) => polygon(regular(...pair(s), n)), [['Sides', '5']]);
register('Polygons', 'Square', ['point', 'point'], (s) => polygon(regular(...pair(s), 4)));
register('Polygons', 'Rectangle', pointInputs, (s) => {
  const [a, b, c] = points(s), v = perpendicular(unit(sub(b, a))), w = mul(v, dot(sub(c, a), v));
  return polygon([a, b, add(b, w), add(a, w)]);
});
register('Polygons', 'Parallelogram', pointInputs, (s) => {
  const [a, b, c] = points(s); return polygon([a, b, add(b, sub(c, a)), c]);
});
register('Polygons', 'Rhombus', pointInputs, (s) => {
  const [a, b, c] = points(s), arm = mul(unit(sub(c, a)), distance(a, b));
  return polygon([a, b, add(b, arm), add(a, arm)]);
});
register('Polygons', 'Trapezium', pointInputs, (s, [ratio]) => {
  const [a, b, c] = points(s);
  requireGeometry(ratio > 0, 'Enter a positive ratio for the parallel sides.');
  return polygon([a, b, add(c, mul(sub(b, a), ratio)), c]);
}, [['Top to bottom ratio', '0.5']]);
register('Polygons', 'Star polygon', ['point', 'point'], (s, [n, k]) => {
  const vertices = regular(...pair(s), n);
  count(k, 1, Math.floor((n - 1) / 2));
  const visited = new Set<number>(), rings: Point2[][] = [];
  for (let i = 0; i < n; i++) {
    if (visited.has(i)) continue;
    const ring: Point2[] = [];
    for (let j = i; !visited.has(j); j = (j + k) % n) {
      visited.add(j);
      ring.push(vertices[j]);
    }
    rings.push(ring);
  }
  return paths(rings, true, true);
}, [['Vertices', '5'], ['Step', '2']]);
register('Polygons', 'Convex hull', pointInputs, (s) => {
  const hull = convexHull(points(s));
  return hull.length === 1 ? point(hull[0]) : hull.length === 2 ? linear('segment', hull[0], hull[1]) : polygon(hull);
}, [], 'point');
register('Polygons', 'Polygon centroid', ['polygon'], ([s]) => point(centroid(ring(s))));
register('Polygons', 'Polygon diagonals', ['polygon'], ([s]) => {
  const vertices = ring(s);
  return paths(vertices.flatMap((p, i) => vertices.slice(i + 2, i ? undefined : -1).map((q) => [p, q])));
});
register('Polygons', 'Interior angles', ['polygon'], ([s]) => {
  const p = ring(s);
  nondegeneratePolygon(p);
  const winding = Math.sign(signedArea(p));
  return group(p.map((b, i) => {
    const u = sub(b, p[(i + p.length - 1) % p.length]), v = sub(p[(i + 1) % p.length], b);
    return result(degrees(Math.PI - winding * Math.atan2(cross(u, v), dot(u, v))).toFixed(2) + '°', b);
  }));
});
function triangulate(p: Point2[]) {
  nondegeneratePolygon(p);
  const remaining = [...p], triangles: Polygon[] = [];
  const winding = Math.sign(signedArea(p));
  while (remaining.length > 3) {
    const i = remaining.findIndex((b, i, list) => {
      const a = list[(i + list.length - 1) % list.length], c = list[(i + 1) % list.length];
      return winding * cross(sub(b, a), sub(c, b)) > EPS &&
        list.every((p) => p === a || p === b || p === c || containment(p, [a, b, c]) === 'Outside');
    });
    requireGeometry(i >= 0, 'An ear could not be found for this polygon.');
    triangles.push(polygon([remaining[(i + remaining.length - 1) % remaining.length], remaining[i], remaining[(i + 1) % remaining.length]]));
    remaining.splice(i, 1);
  }
  return [...triangles, polygon(remaining)];
}
register('Polygons', 'Polygon triangulation', ['polygon'], ([s]) => group(triangulate(ring(s))));

function transform(s: Shape, map: (p: Point2) => Point2, similarity?: number): Shape {
  if (s.kind === 'point') return point(map(s.at));
  if (isLinear(s)) {
    const a = map(s.a), b = map(s.b);
    return distance(a, b) <= EPS ? point(a) : linear(s.kind, a, b);
  }
  if (s.kind === 'circle' && similarity !== undefined) return circle(map(s.center), s.radius * Math.abs(similarity));
  if (s.kind === 'polygon') return polygon(s.points.map(map));
  if (s.kind === 'curve') return { ...s, at: (t) => map(s.at(t)),
    exactLength: s.exactLength !== undefined && similarity !== undefined ? s.exactLength * Math.abs(similarity) : undefined };
  if (s.kind === 'circle' || (s.kind === 'conic' && s.conic === 'ellipse')) {
    const center = map(s.center);
    const first: Point2 = s.kind === 'circle' ? [s.radius, 0] : mul(s.axes[0], s.a);
    const second: Point2 = s.kind === 'circle' ? [0, s.radius] : mul(s.axes[1], s.b);
    const u = sub(map(add(s.center, first)), center), v = sub(map(add(s.center, second)), center);
    const xx = u[0] ** 2 + v[0] ** 2, yy = u[1] ** 2 + v[1] ** 2, xy = u[0]*u[1] + v[0]*v[1];
    const delta = Math.hypot(xx - yy, 2*xy);
    const a = Math.sqrt((xx + yy + delta) / 2);
    const b = a ? Math.abs(cross(u, v)) / a : 0;
    const axis = polar(Math.atan2(2*xy, xx - yy) / 2);
    if (a <= EPS) return point(center);
    if (b <= EPS) return linear('segment', sub(center, mul(axis, a)), add(center, mul(axis, a)));
    return conic('ellipse', center, axis, a, b);
  }
  if (s.kind === 'conic') return group(conicCurves(s).map((curve) => transform(curve, map)));
  if (s.kind === 'paths') return paths(s.paths.map((p) => p.map(map)), s.closed, s.filled);
  if (s.kind === 'group') return group(s.shapes.map((child) => transform(child, map, similarity)));
  throw Error('Select a point, line, circle, polygon, or supported curve.');
}
register('Transform', 'Translate by vector', ['object', 'vector'], ([s, v]) => transform(s, (p) => add(p, direction(v)), 1));
register('Transform', 'Rotate around point', ['object', 'point'], ([s, center], [angle]) => {
  const [c] = points([center]), [cos, sin] = polar(radians(angle));
  return transform(s, (p) => {
    const [x, y] = sub(p, c); return add(c, [cos*x - sin*y, sin*x + cos*y]);
  }, 1);
}, [['Angle in degrees', '90']]);
register('Transform', 'Reflect about line', ['object', 'line'], ([s, l]) => transform(s, (p) => sub(mul(foot(p, line(l)), 2), p), 1));
register('Transform', 'Reflect about point', ['object', 'point'], ([s, c]) => transform(s, (p) => sub(mul(points([c])[0], 2), p), 1));
register('Transform', 'Reflect about circle', ['point', 'circle'], ([s, c]) => {
  const { center, radius } = disk(c), delta = sub(points([s])[0], center), length = norm(delta);
  requireGeometry(length > EPS && radius > EPS, 'Circle inversion requires a positive radius and a point away from the center.');
  return point(add(center, mul(delta, (radius / length) ** 2)));
});
register('Transform', 'Dilate', ['object', 'point'], ([s, c], [k]) => {
  const [center] = points([c]);
  return k === 0 ? point(center) : transform(s, (p) => add(center, mul(sub(p, center), k)), k);
}, [['Scale factor', '2']]);
for (const name of ['Stretch horizontally', 'Stretch vertically', 'Shear']) register('Transform', name, ['object', 'point'], ([s, c], [k]) => {
  const [origin] = points([c]);
  return transform(s, (p) => {
    const [x, y] = sub(p, origin);
    return add(origin, name === 'Shear' ? [x + k*y, y] : name === 'Stretch horizontally' ? [k*x, y] : [x, k*y]);
  });
}, [['Factor', '2']]);
const matrixParameters: Parameter[] = [['a', '1'], ['b', '0'], ['c', '0'], ['d', '1'], ['Translation x', '0'], ['Translation y', '0']];
const affine = (n: number[]) => ([x, y]: Point2): Point2 => [n[0]*x + n[1]*y + n[4], n[2]*x + n[3]*y + n[5]];
register('Transform', 'Matrix transformation', ['object'], ([s], n) => transform(s, affine(n)), matrixParameters);
register('Transform', 'Composite transformation', ['object'], ([s], n) => transform(s, (p) => affine(n.slice(6))(affine(n.slice(0, 6))(p))),
  [1, 2].flatMap((i) => matrixParameters.map(([label, value]): Parameter => [i + ' · ' + label, value])));


const measure = (name: string, inputs: Input[], calculate: Tool['calculate'], params?: Parameter[]) =>
  register('Measure', name, inputs, calculate, params);
const angleBetween = (a: Point2, b: Point2) => degrees(Math.atan2(Math.abs(cross(unit(a), unit(b))), dot(unit(a), unit(b))));
const length = (s: Shape) => {
  requireGeometry(s.kind !== 'line' && s.kind !== 'ray' && !(s.kind === 'curve' && s.unbounded), 'Choose a bounded path.');
  if (s.kind === 'circle') return tau * s.radius;
  if (s.kind === 'curve' && s.exactLength !== undefined) return s.exactLength;
  const runs = outline(s);
  requireGeometry(runs.length === 1 || s.kind === 'paths', 'Length is undefined across a discontinuity.');
  return runs.flatMap((run) => edges(run, false)).reduce((sum, { a, b }) => sum + distance(a, b), 0);
};
const area = (s: Shape) => {
  if (s.kind === 'circle') return Math.PI * s.radius ** 2;
  if (s.kind === 'paths' && s.area !== undefined) return s.area;
  if (s.kind === 'paths' && s.filled) return Math.abs(s.paths.reduce((sum, ring) => sum + signedArea(ring), 0));
  requireGeometry(s.kind === 'polygon', 'Choose a bounded region.');
  nondegeneratePolygon(s.points);
  return Math.abs(signedArea(s.points));
};
measure('Distance', ['point', 'point'], (s) => { const [a, b] = pair(s); return result(distance(a, b), midpoint(a, b)); });
measure('Point-to-line distance', ['point', 'line'], ([p, s]) => {
  const [a] = points([p]); return result(distance(a, foot(a, line(s))), a);
});
measure('Point-to-segment distance', ['point', 'segment'], ([p, s]) => {
  const [a] = points([p]); return result(distance(a, project(a, line(s))), a);
});
measure('Length', ['path'], ([s]) => result(length(s)));
measure('Angle', pointInputs, (s) => {
  const [a, b, c] = points(s); return result(angleBetween(sub(a, b), sub(c, b)).toFixed(3) + '°', b);
});
measure('Angle between lines', ['line', 'line'], ([a, b]) => result(angleBetween(direction(a), direction(b)).toFixed(3) + '°'));
measure('Angle with given size', ['point', 'point'], (s, [angle]) => {
  const [a, b] = pair(s); return linear('ray', a, add(a, polar(argument(sub(b, a)) + radians(angle))));
}, [['Angle in degrees', '45']]);
measure('Slope', ['line'], ([s]) => {
  const [x, y] = direction(s);
  requireGeometry(Math.abs(x) > EPS, 'Vertical lines have undefined slope.');
  return result(y / x);
});
measure('Radius', ['circle'], ([s]) => result(disk(s).radius, disk(s).center));
measure('Circumference', ['circle'], ([s]) => result(tau * disk(s).radius, disk(s).center));
measure('Perimeter', ['region'], ([s]) => {
  if (s.kind === 'polygon') nondegeneratePolygon(s.points);
  return result(length(s));
});
measure('Area', ['region'], ([s]) => result(area(s)));
measure('Signed area', ['polygon'], ([s]) => {
  nondegeneratePolygon(ring(s)); return result(signedArea(ring(s)));
});
measure('Arc length', ['curve'], ([s]) => result(length(s)));
measure('Sector area', ['region'], ([s]) => result(area(s)));
measure('Curvature', ['curve'], ([s], [t]) => {
  const d = differential(asCurve(s), t); return result(Math.abs(d.curvature), d.p);
}, [['Curve parameter', '0']]);
measure('Ratio', ['path', 'path'], ([a, b]) => {
  const denominator = length(b);
  requireGeometry(denominator > EPS, 'The denominator is zero.');
  return result(length(a) / denominator);
});
measure('Coordinates', ['point'], (s) => {
  const [p] = points(s); return result('(' + p.map((n) => Number(n.toPrecision(7))).join(', ') + ')', p);
});
measure('Equation', ['object'], ([s]) => {
  const f = (n: number) => Number(n.toPrecision(7));
  if (isLinear(s)) {
    const n = unit(perpendicular(direction(s)));
    return result(f(n[0]) + 'x + (' + f(n[1]) + ')y = ' + f(dot(n, s.a)));
  }
  if (s.kind === 'circle') return result('(x − ' + f(s.center[0]) + ')² + (y − ' + f(s.center[1]) + ')² = ' + f(s.radius ** 2));
  if (s.kind === 'implicit' && s.equation) return result(s.equation);
  throw Error('Select a line, circle, or implicit equation.');
});
measure('Bounding box', ['object'], ([s]) => {
  requireGeometry(s.kind !== 'line' && s.kind !== 'ray' && s.kind !== 'implicit' &&
    !(s.kind === 'curve' && s.unbounded) && !(s.kind === 'conic' && s.conic !== 'ellipse'), 'Choose a bounded object.');
  const ps = s.kind === 'point' ? [s.at] : s.kind === 'circle'
    ? [sub(s.center, [s.radius, s.radius]), add(s.center, [s.radius, s.radius])]
    : s.kind === 'conic' ? [
      sub(s.center, [Math.hypot(s.a*s.axes[0][0], s.b*s.axes[1][0]), Math.hypot(s.a*s.axes[0][1], s.b*s.axes[1][1])]),
      add(s.center, [Math.hypot(s.a*s.axes[0][0], s.b*s.axes[1][0]), Math.hypot(s.a*s.axes[0][1], s.b*s.axes[1][1])]),
    ] : outline(s).flat();
  requireGeometry(ps.length, 'The object has no finite bounds.');
  const xs = ps.map(([x]) => x), ys = ps.map(([, y]) => y);
  const [left, right, bottom, top] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (near(left, right) && near(bottom, top)) return point([left, bottom]);
  if (near(left, right) || near(bottom, top)) return linear('segment', [left, bottom], [right, top]);
  return polygon([[left, bottom], [right, bottom], [right, top], [left, top]]);
});

const vector = (a: Point2, d: Point2) => linear('vector', a, add(a, d));
const vec = (name: string, inputs: Input[], calculate: Tool['calculate'], params?: Parameter[], more?: Input) =>
  register('Vectors', name, inputs, calculate, params, more);
vec('Vector between points', ['point', 'point'], (s) => linear('vector', ...pair(s)));
vec('Vector by components', [], (_, [x, y]) => vector([0, 0], [x, y]), [['X component', '3'], ['Y component', '2']]);
vec('Vector from point', ['point', 'vector'], ([p, s]) => vector(points([p])[0], direction(s)));
vec('Unit vector', ['vector'], ([a]) => vector(line(a).a, unit(direction(a))));
vec('Perpendicular vector', ['vector'], ([a], [sign]) => vector(line(a).a,
  mul(perpendicular(direction(a)), sign < 0 ? -1 : 1)), [['Direction (+1 or −1)', '1']]);
vec('Vector addition', ['vector', 'vector'], (s) => vector(line(s[0]).a, s.map(direction).reduce(add)), [], 'vector');
vec('Vector subtraction', ['vector', 'vector'], ([a, b]) => vector(line(a).a, sub(direction(a), direction(b))));
vec('Scalar multiplication', ['vector'], ([a], [k]) => vector(line(a).a, mul(direction(a), k)), [['Factor', '2']]);
vec('Dot product', ['vector', 'vector'], ([a, b]) => result(dot(direction(a), direction(b))));
vec('Cross product', ['vector', 'vector'], ([a, b]) => result(cross(direction(a), direction(b))));
vec('Vector projection', ['vector', 'vector'], ([a, b]) => {
  const u = unit(direction(b)); return vector(line(a).a, mul(u, dot(direction(a), u)));
});
vec('Vector magnitude', ['vector'], ([a]) => result(norm(direction(a))));
vec('Angle between vectors', ['vector', 'vector'], ([a, b]) => result(angleBetween(direction(a), direction(b)).toFixed(3) + '°'));

register('Curves', 'Bézier curve', ['point', 'point'], (s) => {
  const ps = points(s);
  return pathShape((t) => {
    let level = ps;
    while (level.length > 1) level = level.slice(0, -1).map((p, i) => add(p, mul(sub(level[i + 1], p), t)));
    return level[0];
  }, 0, 1);
}, [], 'point');
register('Curves', 'Spline', pointInputs, (s) => {
  const ps = points(s);
  return pathShape((t) => {
    const i = Math.min(ps.length - 2, Math.floor(t)), u = t - i;
    const p = ps[i], q = ps[i + 1];
    const m = mul(sub(q, ps[Math.max(0, i - 1)]), 0.5);
    const n = mul(sub(ps[Math.min(ps.length - 1, i + 2)], p), 0.5);
    return add(add(mul(p, 2*u**3 - 3*u**2 + 1), mul(q, -2*u**3 + 3*u**2)), add(mul(m, u**3 - 2*u**2 + u), mul(n, u**3 - u**2)));
  }, 0, ps.length - 1);
}, [], 'point');
register('Curves', 'Contour curve', [], (_, [, level], [expression], constants) => {
  const f = compile(expression, constants, 'xy');
  return { kind: 'implicit', field: (x, y) => f(x, y) - level, equation: expression + ' = ' + level };
}, [['Expression F(x,y)', 'x^2 + y^2'], ['Level', '4']]);
register('Curves', 'Inequality region', [], (_, _n, [expression], constants) => {
  const parts = /^(.+?)(<=|>=|<|>)([^<>=]+)$/.exec(expression);
  requireGeometry(parts, 'Enter one inequality in x and y.');
  const f = compile(parts[1], constants, 'xy'), g = compile(parts[3], constants, 'xy');
  const sign = parts[2][0] === '<' ? 1 : -1;
  return { kind: 'implicit', field: (x, y) => sign * (f(x, y) - g(x, y)), shaded: true, strict: parts[2].length === 1 };
}, [['Expression in x and y', 'x^2 + y^2 <= 4']]);
register('Curves', 'Offset curve', ['curve'], ([s], [d]) => {
  const c = asCurve(s);
  return { ...c, exactLength: undefined, at: (t) => {
    try { const { p, first } = differential(c, t); return add(p, mul(perpendicular(unit(first)), d)); }
    catch { return [NaN, NaN]; }
  } };
}, [['Signed offset distance', '1']]);
function curvatureCenter(c: Curve, t: number) {
  const { p, first, curvature } = differential(c, t);
  requireGeometry(Math.abs(curvature) > EPS, 'Curvature is zero or undefined.');
  return circle(add(p, mul(perpendicular(unit(first)), 1 / curvature)), Math.abs(1 / curvature));
}
register('Curves', 'Osculating circle', ['curve'], ([s], [t]) => curvatureCenter(asCurve(s), t), [['Curve parameter', '0']]);
register('Curves', 'Evolute', ['curve'], ([s]) => {
  const c = asCurve(s);
  return { ...c, exactLength: undefined, at: (t) => {
    try { return curvatureCenter(c, t).center; } catch { return [NaN, NaN]; }
  } };
});
register('Curves', 'Involute', ['curve'], ([s]) => {
  const c = asCurve(s);
  requireGeometry(!c.unbounded, 'Give the source curve a finite parameter range.');
  const n = 512, dt = (c.to - c.from) / n, arc = [0];
  for (let i = 1; i <= n; i++) {
    const a = c.at(c.from + (i - 1) * dt), b = c.at(c.from + i * dt);
    requireGeometry(finite(a) && finite(b), 'Arc-length parameterization requires a continuous curve.');
    arc.push(arc[i - 1] + distance(a, b));
  }
  return { ...c, exactLength: undefined, at: (t) => {
    const { p, first } = differential(c, t);
    const index = clamp(Math.floor((t - c.from) / dt), 0, n);
    const length = arc[index] + distance(p, c.at(c.from + index * dt));
    return sub(p, mul(unit(first), length * Math.sign(dt)));
  } };
});
register('Curves', 'Curve envelope', [], (_, [, , from, to], [x, y], constants) => {
  requireGeometry(from < to, 'Enter an increasing parameter interval.');
  const cx = compile(x, constants, 'xy'), cy = compile(y, constants, 'xy');
  return pathShape((t) => {
    const h = 1e-4 * Math.max(1, Math.abs(t));
    const derivative = (u: number): Point2 => [(cx(u, t+h) - cx(u, t-h))/(2*h), (cy(u, t+h) - cy(u, t-h))/(2*h)];
    const a = derivative(0), b = sub(derivative(1), a);
    const tangent: Point2 = [cx(1, t) - cx(0, t), cy(1, t) - cy(0, t)];
    const denominator = cross(tangent, b);
    if (Math.abs(denominator) <= EPS) return [NaN, NaN];
    const u = -cross(tangent, a) / denominator;
    if (![cx, cy].every((f) => near(f(2, t) - f(1, t), f(1, t) - f(0, t)))) return [NaN, NaN];
    return [cx(u, t), cy(u, t)];
  }, from, to);
}, [['Expression x(x,y), linear in x', 'cos(y) - x*sin(y)'], ['Expression y(x,y), linear in x', 'sin(y) + x*cos(y)'], ['Family parameter start', '0'], ['Family parameter end', '2*pi']]);
register('Curves', 'Locus equation', ['point', 'point'], (s) => {
  const [a, b] = pair(s);
  const u = unit(sub(b, a)), c = midpoint(a, b);
  return { kind: 'implicit', field: (x, y) => dot(sub([x, y], c), u),
    equation: u[0] + 'x + (' + u[1] + ')y = ' + dot(c, u) };
});


function distinct(ps: Point2[]) {
  const unique: Point2[] = [];
  for (const p of ps) if (!unique.some((q) => distance(p, q) <= 1e-7)) unique.push(p);
  return unique;
}
function rawSegments(s: Shape) {
  return isLinear(s) ? [s] : outline(s).flatMap((p) => edges(p, false));
}
function curveFieldHits(curve: Curve, field: (x: number, y: number) => number) {
  const { at, from, to } = curve, n = 640;
  const evaluate = (t: number) => field(...at(t));
  const samples = Array.from({ length: n + 1 }, (_, i) => {
    const t = from + (to - from) * i / n;
    return { t, value: evaluate(t) };
  });
  if (samples.every(({ value }) => !Number.isFinite(value) || Math.abs(value) <= EPS)) return [];
  const hits: Point2[] = [];
  function add(t: number) {
    if (Math.abs(evaluate(t)) <= 1e-6) hits.push(at(t));
  }
  for (let i = 0; i <= n; i++) {
    const { t, value } = samples[i];
    if (!Number.isFinite(value)) continue;
    if (Math.abs(value) <= EPS && (i === 0 || Math.abs(samples[i - 1].value) > EPS) &&
      (i === n || Math.abs(samples[i + 1].value) > EPS)) add(t);
    if (i === n) continue;
    const after = samples[i + 1];
    if (value * after.value < 0) {
      let a = t, b = after.t;
      for (let j = 0; j < 40; j++) {
        const m = (a + b) / 2;
        if (Math.sign(evaluate(m)) === Math.sign(value)) a = m;
        else b = m;
      }
      add((a + b) / 2);
    } else if (i > 0 && Math.abs(value) < Math.abs(samples[i - 1].value) && Math.abs(value) < Math.abs(after.value)) {
      let a = samples[i - 1].t, b = after.t;
      for (let j = 0; j < 35; j++) {
        const m = a + (b-a)/3, p = b - (b-a)/3;
        if (Math.abs(evaluate(m)) < Math.abs(evaluate(p))) b = p;
        else a = m;
      }
      add((a + b) / 2);
    }
  }
  return distinct(hits);
}

export function intersections(a: Shape, b: Shape, window?: [number, number, number, number]) {
  if (a.kind === 'implicit' || b.kind === 'implicit') {
    if (a.kind === 'implicit' && b.kind === 'implicit') return [];
    const field = a.kind === 'implicit' ? a.field : (b as Extract<Shape, { kind: 'implicit' }>).field;
    const source = a.kind === 'implicit' ? b : a;
    const [x0, x1, y0, y1] = window ?? [-50, 50, -50, 50];
    const extent = Math.hypot(x1 - x0, y1 - y0);
    const linearCurve = (line: Linear) => {
      const reach = extent / Math.max(EPS, norm(direction(line)));
      const middle = lineParameter([(x0+x1)/2, (y0+y1)/2], line, false);
      const first = line.kind === 'line' ? middle - reach : line.kind === 'ray' ? Math.max(0, middle - reach) : 0;
      const last = line.kind === 'line' || line.kind === 'ray' ? Math.max(first, middle + reach) : 1;
      return pathShape((t) => along(line, t), first, last);
    };
    const curves = source.kind === 'curve' ? [source] : source.kind === 'circle' ? [circular(source)]
      : source.kind === 'conic' ? conicCurves(source, extent) : rawSegments(source).map(linearCurve);
    return distinct(curves.flatMap((curve) => curveFieldHits(curve, field)));
  }
  if (a.kind === 'circle' && b.kind === 'circle') {
    const d = distance(a.center, b.center);
    if (d <= EPS || d > a.radius + b.radius + EPS || d < Math.abs(a.radius - b.radius) - EPS) return [];
    const u = unit(sub(b.center, a.center));
    const x = (a.radius ** 2 - b.radius ** 2 + d*d) / (2*d);
    const h = Math.sqrt(Math.max(0, a.radius ** 2 - x*x));
    const p = add(a.center, mul(u, x)), v = mul(perpendicular(u), h);
    return distinct([add(p, v), sub(p, v)]);
  }
  if (isLinear(a) && b.kind === 'circle') {
    const center = foot(b.center, a), r = distance(center, b.center);
    if (r > b.radius + EPS) return [];
    const u = unit(direction(a)), w = mul(u, Math.sqrt(Math.max(0, b.radius ** 2 - r*r)));
    return distinct([add(center, w), sub(center, w)]).filter((p) => distance(project(p, a), p) < 1e-7);
  }
  if (a.kind === 'circle' && isLinear(b)) return intersections(b, a, window);
  const hits: Point2[] = [];
  const right = rawSegments(b);
  for (const u of rawSegments(a)) for (const v of right) {
    const p = lineIntersection(u, v);
    if (p) hits.push(p);
  }
  return distinct(hits);
}
for (const [category, name] of [['Curves', 'Curve intersection'], ['Advanced', 'Path intersection detection']]) {
  const input = name === 'Curve intersection' ? 'object' : 'path';
  register(category, name, [input, input], ([a, b]) => {
    const hits = intersections(a, b);
    requireGeometry(hits.length, 'No isolated intersections were found.');
    return hits.length === 1 ? point(hits[0]) : group(hits.map(point));
  }, name === 'Curve intersection' ? [['Search left', '-10'], ['Search right', '10'], ['Search bottom', '-10'], ['Search top', '10']] : []);
}

function regionRings(s: Shape) {
  if (s.kind === 'circle') return [sampleCurve(circular(s), 192)[0].slice(0, -1)];
  if (s.kind === 'polygon') {
    nondegeneratePolygon(s.points);
    return [s.points];
  }
  if (s.kind === 'paths' && s.filled) return s.paths;
  throw Error('Select a bounded region.');
}

function booleanRegion(a: Shape, b: Shape, includes: (a: boolean, b: boolean) => boolean): Shape {
  const left = regionRings(a), right = regionRings(b);
  const boundary = (rings: Point2[][]) => rings.flatMap((ps) => edges(ps)).filter((e) => distance(e.a, e.b) > EPS);
  const aEdges = boundary(left), bEdges = boundary(right);
  const membership = (p: Point2, rings: Point2[][]) =>
    rings.reduce((inside, r) => (containment(p, r) !== 'Outside') !== inside, false);
  const inside = (p: Point2) => includes(membership(p, left), membership(p, right));
  const boundaryEdges = new Map<string, Linear>();
  const extent = Math.max(1, ...[...left, ...right].map((ps) => ps.length ? Math.max(...ps.map((p) => distance(ps[0], p))) : 0));
  const tolerance = Math.max(1e-8, extent * 1e-9);
  const key = (a: Point2) => a.map((n) => Math.round(n / tolerance)).join(',');
  function process(source: Linear[], cuts: Linear[]) {
    for (const e of source) {
      const values = [0, 1];
      for (const cut of cuts) {
        const p = lineIntersection(e, cut);
        if (p) values.push(lineParameter(p, e));
        else if (Math.abs(cross(unit(direction(e)), unit(direction(cut)))) <= EPS) {
          for (const q of [cut.a, cut.b]) if (distance(project(q, e), q) < tolerance) values.push(lineParameter(q, e));
        }
      }
      values.sort((a, b) => a - b);
      for (let i = 1; i < values.length; i++) {
        const a = along(e, values[i - 1]), b = along(e, values[i]);
        if (distance(a, b) <= tolerance) continue;
        const m = midpoint(a, b), offset = mul(unit(perpendicular(sub(b, a))), tolerance * 4);
        const l = inside(add(m, offset)), r = inside(sub(m, offset));
        if (l === r) continue;
        const start = l ? a : b, end = l ? b : a;
        boundaryEdges.set(key(start) + '|' + key(end), linear('segment', start, end));
      }
    }
  }
  process(aEdges, bEdges);
  process(bEdges, aEdges);
  const byStart = new Map<string, Linear[]>();
  for (const e of boundaryEdges.values()) {
    const id = key(e.a), list = byStart.get(id) ?? [];
    list.push(e);
    byStart.set(id, list);
  }
  const rings: Point2[][] = [];
  const used = new Set<Linear>();
  for (const initial of boundaryEdges.values()) {
    if (used.has(initial)) continue;
    const first = key(initial.a), ring: Point2[] = [];
    let edge: Linear | undefined = initial;
    while (edge && !used.has(edge)) {
      const end: string = key(edge.b);
      used.add(edge);
      ring.push(edge.a);
      if (end === first) {
        if (ring.length >= 3 && Math.abs(signedArea(ring)) > tolerance ** 2) rings.push(ring);
        break;
      }
      const incoming: Point2 = direction(edge);
      const next: Linear[] = (byStart.get(end) ?? []).filter((e) => !used.has(e));
      edge = next.sort((a, b) => {
        const turn = (e: Linear) => wrap(Math.atan2(cross(direction(e), incoming), -dot(direction(e), incoming)));
        return turn(a) - turn(b);
      })[0];
    }
  }
  if (!rings.length && !includes(true, false) && !includes(false, true) && includes(true, true)) {
    const contacts = intersections(a, b);
    const shared: Point2[][] = [];
    if (a.kind !== 'circle' && b.kind !== 'circle') for (const first of aEdges) for (const second of bEdges) {
      const d = direction(first), length = norm(d), unitDirection = mul(d, 1 / length);
      if ([second.a, second.b].some((p) => Math.abs(cross(sub(p, first.a), unitDirection)) > tolerance)) continue;
      const p = lineParameter(second.a, first, false), q = lineParameter(second.b, first, false);
      const lo = Math.max(0, Math.min(p, q)), hi = Math.min(1, Math.max(p, q));
      if (lo <= hi + tolerance / length) {
        const x = along(first, lo), y = along(first, hi);
        if (distance(x, y) > tolerance) shared.push([x, y]);
        else contacts.push(x);
      }
    }
    const isolated = distinct(contacts).filter((p) =>
      !shared.some(([a, b]) => distance(p, project(p, linear('segment', a, b))) <= tolerance));
    return { kind: 'paths', paths: [...shared, ...isolated.map((p) => [p])], filled: true, area: 0 };
  }
  return { kind: 'paths', paths: rings, closed: true, filled: true, area: Math.abs(rings.reduce((sum, p) => sum + signedArea(p), 0)) };
}

const booleanTools: [string, (a: boolean, b: boolean) => boolean][] = [
  ['Union', (a, b) => a || b], ['Region intersection', (a, b) => a && b],
  ['Difference', (a, b) => a && !b], ['Symmetric difference', (a, b) => a !== b],
];
for (const [name, operation] of booleanTools)
  register('Regions', name, ['region', 'region'], ([a, b]) => booleanRegion(a, b, operation));
register('Regions', 'Complement', ['region', 'region'], ([excluded, universe]) => booleanRegion(universe, excluded, (a, b) => a && !b));
register('Regions', 'Region containment', ['point', 'region'], ([p, s]) => result(inside(points([p])[0], s), points([p])[0]));
register('Regions', 'Region boundary', ['region'], ([s]) => s.kind === 'circle' ? circular(s) : paths(regionRings(s), true));
register('Regions', 'Area between curves', ['curve', 'curve'], ([da, db], [from, to]) => {
  requireGeometry(from < to, 'Enter an increasing x interval.');
  const a = asCurve(da), b = asCurve(db), upper: Point2[] = [], lower: Point2[] = [];
  let area = 0, previous = 0;
  const n = 512, dx = (to - from) / n;
  for (let i = 0; i <= n; i++) {
    const x = from + dx * i, p = a.at(x), q = b.at(x);
    requireGeometry(finite(p) && finite(q) && near(p[0], x) && near(q[0], x) &&
      (a.unbounded || x >= a.from - EPS && x <= a.to + EPS) && (b.unbounded || x >= b.from - EPS && x <= b.to + EPS),
      'Select two function graphs defined across this interval.');
    const delta = p[1] - q[1];
    if (i) {
      const midX = x - dx / 2, mid = a.at(midX)[1] - b.at(midX)[1];
      requireGeometry(Number.isFinite(mid) && Math.abs(mid - (delta + previous) / 2) <= Math.max(1, Math.abs(delta - previous)),
        'The curves may have a discontinuity inside the interval.');
      const u = Math.abs(previous), v = Math.abs(delta);
      area += dx / 2 * (delta * previous < 0 ? (u*u + v*v) / (u + v) : u + v);
    }
    upper.push(p[1] >= q[1] ? p : q);
    lower.push(p[1] >= q[1] ? q : p);
    previous = delta;
  }
  return { kind: 'paths', paths: [[...upper, ...lower.reverse()]], closed: true, filled: true, area };
}, [['From x', '-2'], ['To x', '2']]);
register('Advanced', 'Polygon clipping', ['polygon', 'polygon'], ([a, b]) => booleanRegion(a, b, (a, b) => a && b));

function clipHalfPlane(p: Point2[], center: Point2, normal: Point2) {
  const clipped: Point2[] = [];
  for (const { a, b } of edges(p)) {
    const da = dot(sub(a, center), normal), db = dot(sub(b, center), normal);
    if (da <= EPS) clipped.push(a);
    if (da < -EPS && db > EPS || da > EPS && db < -EPS) clipped.push(add(a, mul(sub(b, a), da / (da - db))));
  }
  return distinct(clipped);
}
register('Advanced', 'Voronoi diagram', ['point', 'point'], (s, [xmin, xmax, ymin, ymax]) => {
  requireGeometry(xmin < xmax && ymin < ymax, 'Enter increasing clipping bounds.');
  const sites = distinct(points(s));
  const box: Point2[] = [[xmin, ymin], [xmax, ymin], [xmax, ymax], [xmin, ymax]];
  return group(sites.map((p) => {
    const region = sites.reduce((poly, q) => p === q ? poly : clipHalfPlane(poly, midpoint(p, q), unit(sub(q, p))), box);
    return polygon(region);
  }).filter(({ points }) => points.length >= 3));
}, [['Left', '-10'], ['Right', '10'], ['Bottom', '-10'], ['Top', '10']], 'point');
register('Advanced', 'Delaunay triangulation', pointInputs, (s) => {
  const sites = distinct(points(s));
  const boundary = convexHull(sites);
  requireGeometry(boundary.length >= 3, 'Three noncollinear sites are required.');
  const center = mul(sites.reduce(add), 1 / sites.length), r = 32 * Math.max(...sites.map((p) => distance(center, p)));
  const initial = [add(center, [-r, -r]), add(center, [r, -r]), add(center, [0, r])];
  let triangles = [initial];
  for (const p of sites) {
    const bad = new Set(triangles.filter(([a, b, c]) => {
      const circle = circumcircle(a, b, c);
      return distance(p, circle.center) <= circle.radius + EPS;
    }));
    const boundary = new Map<string, { a: Point2; b: Point2; count: number }>();
    for (const t of bad) for (const { a, b } of edges(t)) {
      const key = [a.join(','), b.join(',')].sort().join('|');
      const entry = boundary.get(key) ?? { a, b, count: 0 };
      entry.count++;
      boundary.set(key, entry);
    }
    triangles = triangles.filter((t) => !bad.has(t));
    for (const { a, b, count } of boundary.values()) {
      if (count === 1 && Math.abs(cross(sub(b, a), sub(p, a))) > EPS * distance(a, b) * distance(a, p))
        triangles.push([a, b, p]);
    }
  }
  return group(triangles.filter((t) => t.every((p) => !initial.includes(p))).map(polygon));
}, [], 'point');
register('Advanced', 'Minimum spanning tree', ['point', 'point'], (s) => {
  const ps = points(s), connected = new Set([0]), tree: Point2[][] = [];
  while (connected.size < ps.length) {
    let best = Infinity, a = 0, b = -1;
    for (const i of connected) for (let j = 0; j < ps.length; j++) if (!connected.has(j)) {
      const d = distance(ps[i], ps[j]);
      if (d < best) { best = d; a = i; b = j; }
    }
    tree.push([ps[a], ps[b]]);
    connected.add(b);
  }
  return paths(tree);
}, [], 'point');
register('Advanced', 'Closest pair', ['point', 'point'], (s) => {
  const ps = points(s);
  let best = Infinity, pair: [Point2, Point2] = [ps[0], ps[1]];
  ps.forEach((p, i) => ps.slice(i + 1).forEach((q) => {
    const d = distance(p, q);
    if (d < best) { best = d; pair = [p, q]; }
  }));
  return linear('segment', ...pair);
}, [], 'point');
register('Advanced', 'Minimum enclosing circle', ['point'], (s) => {
  const ps = distinct(points(s)), h = convexHull(ps);
  if (h.length === 1) return circle(h[0], 0);
  let best: Circle | undefined;
  function tryCircle(c: Circle) {
    if ((!best || c.radius < best.radius) && h.every((p) => distance(p, c.center) <= c.radius + EPS)) best = c;
  }
  for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) {
    tryCircle(circle(midpoint(h[i], h[j]), distance(h[i], h[j]) / 2));
    for (let k = j + 1; k < h.length; k++) {
      try { tryCircle(circumcircle(h[i], h[j], h[k])); } catch { /* Collinear triples have no circumcircle. */ }
    }
  }
  requireGeometry(best, 'An enclosing circle could not be determined.');
  return best;
}, [], 'point');
register('Advanced', 'Minimum-area rectangle', pointInputs, (s) => {
  const h = convexHull(points(s));
  if (h.length === 1) return point(h[0]);
  if (h.length === 2) return linear('segment', h[0], h[1]);
  let best = Infinity, corners: Point2[] = [];
  for (const edge of edges(h)) {
    const u = unit(direction(edge)), v = perpendicular(u);
    const xs = h.map((p) => dot(p, u)), ys = h.map((p) => dot(p, v));
    const left = Math.min(...xs), right = Math.max(...xs), bottom = Math.min(...ys), top = Math.max(...ys);
    const size = (right - left) * (top - bottom);
    if (size < best) {
      best = size;
      corners = [[left, bottom], [right, bottom], [right, top], [left, top]].map(([x, y]) => add(mul(u, x), mul(v, y)));
    }
  }
  return polygon(corners);
}, [], 'point');
register('Advanced', 'Inscribed polygon', ['circle', ...pointInputs], ([s, ...ps]) => polygon(points(ps).map((p) => closest(p, s))), [], 'point');


function comparePolygons(a: Point2[], b: Point2[], allowScale: boolean) {
  nondegeneratePolygon(a);
  nondegeneratePolygon(b);
  if (a.length !== b.length) return false;
  const aRef = distance(a[0], a[1]);
  for (const direction of [-1, 1]) for (let start = 0; start < b.length; start++) {
    const map = (i: number) => b[(start + direction*i + b.length) % b.length];
    const scale = allowScale ? distance(map(0), map(1)) / aRef : 1;
    const same = a.every((p, i) => a.slice(i + 1).every((q, j) =>
      near(distance(p, q) * scale, distance(map(i), map(i + j + 1)))));
    if (same) return true;
  }
  return false;
}
const relate = (name: string, inputs: Input[], calculate: Tool['calculate'], more?: Input) =>
  register('Relationships', name, inputs, calculate, [], more);
relate('Are parallel', ['line', 'line'], ([a, b]) => result(near(cross(unit(direction(a)), unit(direction(b))), 0)));
relate('Are perpendicular', ['line', 'line'], ([a, b]) => result(near(dot(unit(direction(a)), unit(direction(b))), 0)));
relate('Are collinear', pointInputs, (s) => {
  const [a, ...rest] = points(s), b = rest.find((p) => distance(a, p) > EPS);
  return result(!b || rest.every((p) => near(cross(unit(sub(b, a)), sub(p, a)), 0)));
}, 'point');
relate('Are concurrent', ['line', 'line', 'line'], (s) => {
  let p: Point2 | undefined;
  const lines = s.map((value) => {
    const a = line(value).a; return linear('line', a, add(a, unit(direction(value))));
  });
  for (const l of lines.slice(1)) {
    p = lineIntersection(lines[0], l);
    if (p) break;
  }
  if (!p) {
    requireGeometry(lines.some((l) => distance(l.a, project(l.a, lines[0])) > EPS), 'Coincident lines have infinitely many common points.');
    return result(false);
  }
  const center = p;
  return result(lines.every((l) => distance(center, project(center, l)) <= EPS));
}, 'line');
relate('Are concyclic', [...pointInputs, 'point'], (s) => {
  const ps = distinct(points(s));
  requireGeometry(ps.length >= 3, 'Choose at least three distinct points.');
  const h = convexHull(ps);
  if (h.length < 3) return result(false);
  const c = circumcircle(h[0], h[1], h[2]);
  return result(ps.every((p) => near(distance(c.center, p), c.radius)));
}, 'point');
relate('Are equal in length', ['path', 'path'], ([a, b]) => result(near(length(a), length(b))));
for (const [name, similar] of [['Are congruent', false], ['Are similar', true]] as const) {
  relate(name, ['object', 'object'], ([a, b]) => {
    if (a.kind === 'polygon' && b.kind === 'polygon') return result(comparePolygons(a.points, b.points, similar));
    if (a.kind === 'circle' && b.kind === 'circle') return result(similar ? a.radius > EPS && b.radius > EPS : near(a.radius, b.radius));
    if (a.kind === 'segment' && b.kind === 'segment') return result(similar ? length(a) > EPS && length(b) > EPS : near(length(a), length(b)));
    throw Error('Choose two polygons, circles, or segments of the same type.');
  });
}
relate('Is tangent', ['path', 'path'], ([a, b]) => {
  if (a.kind === 'circle' && b.kind === 'circle') {
    const gap = distance(a.center, b.center);
    requireGeometry(a.radius > EPS && b.radius > EPS && !(gap <= EPS && near(a.radius, b.radius)), 'Tangency is undefined here.');
    return result(near(gap, a.radius + b.radius) || near(gap, Math.abs(a.radius - b.radius)));
  }
  const c = a.kind === 'circle' ? a : b.kind === 'circle' ? b : undefined;
  const l = isLinear(a) ? a : isLinear(b) ? b : undefined;
  requireGeometry(c && l && c.radius > EPS, 'Choose two circles or a circle and a linear object.');
  const foot = project(c.center, l, false);
  return result(near(distance(foot, c.center), c.radius) && near(distance(foot, project(foot, l)), 0));
});
relate('Is inside', ['point', 'region'], ([p, s]) => result(inside(points([p])[0], s), points([p])[0]));
relate('Is convex', ['polygon'], ([s]) => {
  const p = ring(s), winding = Math.sign(signedArea(p));
  nondegeneratePolygon(p);
  return result(p.every((a, i) => winding * cross(sub(p[(i + 1) % p.length], a), sub(p[(i + 2) % p.length], a)) >= -EPS));
});
function overlapping(a: Shape, b: Shape) {
  if (a.kind === 'circle' && b.kind === 'circle') return near(distance(a.center, b.center), 0) && near(a.radius, b.radius);
  if (!isLinear(a) || !isLinear(b)) return false;
  const da = direction(a), db = direction(b);
  if (norm(da) < EPS) return near(distance(a.a, project(a.a, b)), 0);
  if (norm(db) < EPS) return near(distance(b.a, project(b.a, a)), 0);
  if (!near(cross(unit(da), unit(db)), 0) || !near(distance(b.a, project(b.a, a, false)), 0)) return false;
  return a.kind === 'line' || b.kind === 'line' || [a.a, a.b].some((p) => near(distance(p, project(p, b)), 0)) ||
    [b.a, b.b].some((p) => near(distance(p, project(p, a)), 0));
}
relate('Is intersecting', ['path', 'path'], ([a, b]) => result(overlapping(a, b) || intersections(a, b).length > 0));
relate('Are coincident', ['object', 'object'], ([a, b]) => {
  if (a.kind === 'point' && b.kind === 'point') return result(near(distance(a.at, b.at), 0));
  if (a.kind === 'circle' && b.kind === 'circle') return result(overlapping(a, b));
  if (isLinear(a) && isLinear(b)) {
    if (a.kind !== b.kind) return result(false);
    if (a.kind === 'line') return result(overlapping(a, b));
    if (a.kind === 'ray') return result(near(distance(a.a, b.a), 0) && near(dot(unit(direction(a)), unit(direction(b))), 1));
    const same = near(distance(a.a, b.a), 0) && near(distance(a.b, b.b), 0);
    return result(same || (a.kind === 'segment' && near(distance(a.a, b.b), 0) && near(distance(a.b, b.a), 0)));
  }
  throw Error('Choose two points, circles, or linear objects.');
});
relate('Is defined', ['object'], ([s]) => result(!!s));
register('Points', 'Locus', ['point'], () => { throw Error('Select a source point and a slider.'); },
  [['Expression slider name', 'a'], ['From', '-4'], ['To', '4']]);


type Residual = (s: Shape[], n: number[]) => number[];
export const constraintResiduals: Record<string, Residual> = Object.create(null);
function constraint(name: string, inputs: Input[], residual: Residual, parameters?: Parameter[]) {
  constraintResiduals[name] = residual;
  register('Constraints', name, inputs, (s, n) => result(
    Math.hypot(...residual(s, n)) <= 1e-6 ? 'Satisfied' : 'Unsatisfied',
  ), parameters);
}
constraint('Coincident constraint', ['point', 'point'], (s) => sub(...pair(s)));
constraint('Fixed point constraint', ['point'], (s, [x, y]) => sub(points(s)[0], [x, y]), [['Fixed x', '0'], ['Fixed y', '0']]);
constraint('Horizontal constraint', ['line'], ([s]) => [direction(s)[1]]);
constraint('Vertical constraint', ['line'], ([s]) => [direction(s)[0]]);
constraint('Parallel constraint', ['line', 'line'], ([a, b]) => [cross(unit(direction(a)), unit(direction(b)))]);
constraint('Perpendicular constraint', ['line', 'line'], ([a, b]) => [dot(unit(direction(a)), unit(direction(b)))]);
constraint('Collinear constraint', pointInputs, (s) => {
  const [a, b, c] = points(s); return [cross(unit(sub(b, a)), sub(c, a))];
});
constraint('Equal length constraint', ['segment', 'segment'], ([a, b]) => [norm(direction(a)) - norm(direction(b))]);
constraint('Equal angle constraint', ['line', 'line', 'line', 'line'], ([a, b, c, d]) => [
  dot(unit(direction(a)), unit(direction(b))) - dot(unit(direction(c)), unit(direction(d))),
]);
constraint('Fixed distance constraint', ['point', 'point'], (s, [d]) => {
  requireGeometry(d >= 0, 'Distance must be nonnegative.');
  const [a, b] = pair(s); return [distance(a, b) - d];
}, [['Distance', '2']]);
constraint('Fixed angle constraint', ['line', 'line'], ([a, b], [angle]) =>
  [Math.atan2(Math.sin(argument(direction(b)) - argument(direction(a)) - radians(angle)),
    Math.cos(argument(direction(b)) - argument(direction(a)) - radians(angle)))], [['Signed angle in degrees', '90']]);
constraint('Concentric constraint', ['circle', 'circle'], ([a, b]) => sub(disk(a).center, disk(b).center));
constraint('Tangency constraint', ['path', 'path'], ([a, b]) => {
  if (a.kind === 'circle' && b.kind === 'circle') {
    requireGeometry(a.radius > EPS && b.radius > EPS, 'Positive circle radii are required.');
    const d = distance(a.center, b.center);
    const external = d - a.radius - b.radius, internal = d - Math.abs(a.radius - b.radius);
    return [Math.abs(external) <= Math.abs(internal) ? external : internal];
  }
  const c = a.kind === 'circle' ? a : b.kind === 'circle' ? b : undefined;
  const l = isLinear(a) ? a : isLinear(b) ? b : undefined;
  requireGeometry(c && l && c.radius > EPS, 'Choose two circles or a circle and a linear object.');
  const p = foot(c.center, l);
  return [distance(p, c.center) - c.radius, distance(p, project(p, l))];
});
constraint('Symmetry constraint', ['point', 'point', 'object'], ([a, b, axis]) => {
  const [p, q] = points([a, b]);
  if (axis.kind === 'point') return sub(add(p, q), mul(axis.at, 2));
  requireGeometry(isLinear(axis), 'Choose a mirror point or line.');
  return sub(add(p, q), mul(foot(p, axis), 2));
});
constraint('Point on path constraint', ['point', 'path'], ([p, s]) => {
  const [a] = points([p]); return sub(a, closest(a, s));
});


register('Circles & conics', 'Circle through three points', pointInputs, (s) => {
  const { a, b, c } = triangle(s); return circumcircle(a, b, c);
});
function centeredRectangle(center: Point2, width: number, height: number, angle: number) {
  requireGeometry(width >= 0 && height >= 0, 'Dimensions must be nonnegative.');
  const u = mul(polar(radians(angle)), width / 2), v = mul(perpendicular(polar(radians(angle))), height / 2);
  return polygon([sub(sub(center, u), v), add(sub(center, v), u), add(add(center, u), v), add(sub(center, u), v)]);
}
register('Polygons', 'Rectangle by center', ['point'], (s, [width, height, angle]) =>
  centeredRectangle(points(s)[0], width, height, angle), [['Width', '4'], ['Height', '2'], ['Rotation in degrees', '0']]);
register('Polygons', 'Square by center', ['point'], (s, [side, angle]) =>
  centeredRectangle(points(s)[0], side, side, angle), [['Side length', '2'], ['Rotation in degrees', '0']]);

