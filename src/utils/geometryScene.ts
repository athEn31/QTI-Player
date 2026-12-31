import { compile, splitExpressions } from './graphMath.ts';
import { curve } from './graphCurves.ts';
import { computeIntersections, isIntersectable, type CustomFns } from './graphIntersections.ts';
import { createVirtualAxis, solveBoundedRegion } from './graphRegions.ts';
import type { GraphObject } from './graphProject.ts';
import {
  EPS, add, circle, distance, finite, isLinear, linear, midpoint, mul, pathShape, point, polygon, requireGeometry, signedArea,
  type Point2, type Shape,
} from './geometryPrimitives.ts';
import { accepts, equationField, intersections, tools } from './geometryTools.ts';

export type Definition = { operation: string; inputs: string[]; parameters: string[] };
export type Resolved =
  | { state: 'defined' | 'degenerate'; value: Shape; error?: undefined }
  | { state: 'undefined'; error: string; value?: undefined };
export function readDefinition(formula: string): Definition {
  const d = JSON.parse(formula) as Definition;
  requireGeometry(d && typeof d.operation === 'string' && Object.hasOwn(tools, d.operation) &&
    Array.isArray(d.inputs) && d.inputs.every((id) => typeof id === 'string') &&
    Array.isArray(d.parameters) && d.parameters.every((p) => typeof p === 'string'), 'Invalid construction definition.');
  return d;
}

export function dependencies(object: GraphObject, objects: GraphObject[]): string[] {
  if (object.kind === 'Construction') {
    try { return readDefinition(object.formula).inputs; } catch { return []; }
  }
  if (object.kind === 'Region') return object.formula.split('|')[0].split(',').filter((id) => id && !id.startsWith('__axis_'));
  const parts = object.formula.split(';').map((p) => p.trim());
  if (object.kind === 'Intersection' || object.kind === 'Midpoint') return parts.slice(0, 2).filter(Boolean);
  if (object.kind === 'Segment' && parts.length === 2 &&
      parts.every((p) => objects.some((o) => o.id === p) || /^[\da-f]{8}-[\da-f-]{27}$/i.test(p))) return parts;
  return [];
}

export function legacyShape(object: GraphObject, shape: Shape): GraphObject | undefined {
  const patch = (kind: GraphObject['kind'], formula: string): GraphObject => ({ ...object, kind, formula });
  if (isLinear(shape)) {
    const kind = ({ line: 'Line', ray: 'Ray', segment: 'Segment', vector: 'Vector' } as const)[shape.kind];
    return patch(kind, shape.a.join(',') + ';' + shape.b.join(','));
  }
  if (shape.kind === 'circle') return patch('Circle', [...shape.center, shape.radius].join(','));
  if (shape.kind === 'polygon') return patch('Polygon', shape.points.map((p) => p.join(',')).join(';'));
  if (shape.kind === 'point') return patch('Point', shape.at.join(','));
}

type Bounds = { xMin: number; xMax: number; yMin: number; yMax: number };

export function objectFunctions(objects: GraphObject[], constants: Record<string, number>): CustomFns {
  const functions: CustomFns = Object.create(null);
  let index = 0;
  for (const object of objects) {
    if (!['Function', 'Surface', 'Polar'].includes(object.kind)) continue;
    index++;
    try {
      const source = object.formula.replace(/^\s*(?:[yzr]|[a-zA-Z]\w*\s*\([^)]*\))\s*=/, '');
      const variables = object.kind === 'Surface' ? 'xy' : object.kind === 'Polar' ? 't' : 'x';
      const f = compile(source, constants, variables, functions);
      const callable = (x: number, y = 0) => f(x, y);
      functions['f' + index] = callable;
      const name = /^\s*([a-zA-Z]\w*)\s*\([^)]*\)\s*=/.exec(object.formula)?.[1];
      const objectName = /^\s*([a-zA-Z]\w*)\s*(?:\([^)]*\))?\s*$/.exec(object.name)?.[1];
      if (name) functions[name] = callable;
      if (objectName) functions[objectName] = callable;
      functions.f ??= callable;
    } catch {
      // Invalid functions report errors on their own objects.
    }
  }
  return functions;
}

export function resolveGeometry(objects: GraphObject[], constants: Record<string, number>, functions: CustomFns, bounds: Bounds) {
  const resolved = new Map<string, Resolved>(), stack = new Set<string>();
  const byId = new Map(objects.map((o) => [o.id, o]));
  const { xMin, xMax, yMin, yMax } = bounds;
  const coordinates = (text: string) => splitExpressions(text, ',;').map((expression) => {
    const v = compile(expression, constants, '', functions)(0, 0);
    requireGeometry(Number.isFinite(v), 'Enter finite values.');
    return v;
  });
  function read(id: string): Resolved {
    if (stack.has(id)) return { state: 'undefined', error: 'Circular dependency.' };
    const existing = resolved.get(id);
    if (existing) return existing;
    const object = byId.get(id);
    if (!object) return { state: 'undefined', error: 'An input was removed.' };
    stack.add(id);
    let entry: Resolved;
    try {
      const value = calculate(object);
      requireGeometry(value.kind !== 'point' || finite(value.at), 'The point is undefined.');
      const degenerate = (value.kind === 'circle' && value.radius <= EPS) ||
        (value.kind === 'polygon' && Math.abs(signedArea(value.points)) <= EPS) ||
        (isLinear(value) && distance(value.a, value.b) <= EPS);
      entry = { state: degenerate ? 'degenerate' : 'defined', value };
    } catch (error) {
      entry = { state: 'undefined', error: error instanceof Error ? error.message : 'Undefined construction.' };
    }
    resolved.set(id, entry);
    stack.delete(id);
    return entry;
  }

  function requireShape(id: string) {
    const { value, error } = read(id);
    requireGeometry(value, error ?? 'An input is undefined.');
    return value;
  }

  function toPoint(id: string) {
    const value = requireShape(id);
    requireGeometry(value.kind === 'point', 'Select a point.');
    return value.at;
  }

  function toLegacy(id: string) {
    if (id === '__axis_x__' || id === '__axis_y__') return createVirtualAxis(id === '__axis_x__' ? 'x' : 'y');
    const value = requireShape(id), original = byId.get(id)!;
    return legacyShape(original, value) ?? original;
  }

  function intersectionPoints(a: string, b: string, search = bounds) {
    const one = requireShape(a), two = requireShape(b);
    const legacyA = toLegacy(a), legacyB = toLegacy(b);
    if (isIntersectable(legacyA.kind) && isIntersectable(legacyB.kind)) {
      return computeIntersections(legacyA, legacyB, constants, functions, search.xMin, search.xMax, [], search.yMin, search.yMax);
    }
    return intersections(one, two, [search.xMin, search.xMax, search.yMin, search.yMax]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  }

  function calculate(o: GraphObject): Shape {
    if (o.kind === 'Construction') {
      const d = readDefinition(o.formula), tool = tools[d.operation];
      requireGeometry(d.inputs.length >= tool.inputs.length && (!!tool.more || d.inputs.length === tool.inputs.length) &&
        d.parameters.length === tool.parameters.length, 'Choose the required inputs and parameters.');
      if (d.operation === 'Is defined') return { kind: 'result', value: !!read(d.inputs[0]).value };
      const shapes = d.inputs.map((id, i) => {
        const input = requireShape(id);
        requireGeometry(accepts(tool.inputs[i] ?? tool.more!, input), 'An input has an incompatible type.');
        return input;
      });
      const values = d.parameters.map((p, i) => {
        if (tool.parameters[i][0].startsWith('Expression') || tool.parameters[i][0] === 'Equation') return 0;
        const n = compile(p, constants, '', functions)(0, 0);
        requireGeometry(Number.isFinite(n), 'Enter a finite parameter.');
        return n;
      });
      if (d.operation === 'Curve intersection') {
        const [xMin, xMax, yMin, yMax] = values;
        requireGeometry(xMin < xMax && yMin < yMax, 'Enter increasing search bounds.');
        const hits = intersectionPoints(d.inputs[0], d.inputs[1], { xMin, xMax, yMin, yMax })
          .filter(([x, y]) => x >= xMin && x <= xMax && y >= yMin && y <= yMax);
        requireGeometry(hits.length, 'No isolated intersections were found in the search domain.');
        return hits.length === 1 ? point(hits[0]) : { kind: 'group', shapes: hits.map(point) };
      }
      if (d.operation === 'Locus') {
        const [slider] = d.parameters, [, from, to] = values;
        requireGeometry(Object.hasOwn(constants, slider) && from < to, 'Choose an existing slider and increasing bounds.');
        const source = d.inputs[0];
        const at = (t: number): Point2 => {
          const current = { ...constants, [slider]: t };
          const value = resolveGeometry(objects, current, objectFunctions(objects, current), bounds).read(source).value;
          return value?.kind === 'point' ? value.at : [NaN, NaN];
        };
        return pathShape(at, from, to);
      }
      return tool.calculate(shapes, values, d.parameters, constants);
    }
    if (o.kind === 'Midpoint') {
      const ids = dependencies(o, objects);
      if (ids.length === 2) return point(midpoint(toPoint(ids[0]), toPoint(ids[1])));
      const s = requireShape(ids[0]);
      requireGeometry(s.kind === 'segment', 'Select a segment or two points.');
      return point(midpoint(s.a, s.b));
    }
    if (o.kind === 'Intersection') {
      const [a, b, index] = o.formula.split(';').map((s) => s.trim());
      const [left, right, bottom, top] = o.domain ? coordinates(o.domain) : [-50, 50, -50, 50];
      const hits = intersectionPoints(a, b, { xMin: left, xMax: right, yMin: bottom, yMax: top });
      requireGeometry(hits.length, 'No isolated intersection was found.');
      if (index === undefined || index === '') return hits.length === 1 ? point(hits[0]) : { kind: 'group', shapes: hits.map(point) };
      requireGeometry(hits[Number(index)], 'The selected intersection is undefined.');
      return point(hits[Number(index)]);
    }
    if (o.kind === 'Region') {
      const [ids, seed] = o.formula.split('|');
      const [x, y] = coordinates(seed ?? '');
      const boundaries = ids.split(',').map(toLegacy);
      const search = o.domain ? coordinates(o.domain) : [xMin, xMax, yMin, yMax];
      const region = solveBoundedRegion(boundaries, [x, y], boundaries, constants, functions,
        search[0], search[1], search[2], search[3], o.labelFlags);
      requireGeometry(region?.status === 'ok', 'No bounded region was found.');
      return { kind: 'paths', paths: region.ringsWorld, closed: true, filled: true, area: region.area };
    }
    if (o.kind === 'Function' || o.kind === 'Polar' || o.kind === 'Parametric') {
      const at = curve(o, constants, 2, functions) as (t: number) => Point2;
      const [from, to] = o.domain ? coordinates(o.domain) : o.kind === 'Function' ? [xMin, xMax] : [0, 2 * Math.PI];
      requireGeometry(from < to, 'Enter an increasing parameter interval.');
      return pathShape(at, from, to, !o.domain && o.kind === 'Function');
    }
    if (o.kind === 'Implicit') return { kind: 'implicit', field: equationField(o.formula, constants), equation: o.formula };
    if (o.kind === 'Segment') {
      const ids = dependencies(o, objects);
      if (ids.length === 2) return linear('segment', toPoint(ids[0]), toPoint(ids[1]));
    }
    requireGeometry(['Point', 'Dependent Point', 'Line', 'Ray', 'Segment', 'Vector', 'Circle', 'Polygon'].includes(o.kind),
      'Select a supported geometry object.');
    const numbers = coordinates(o.formula);
    const [x, y, z, w] = numbers;
    if (o.kind === 'Point' || o.kind === 'Dependent Point') {
      requireGeometry(numbers.length === 2, 'Enter two coordinates.');
      return point([x, y]);
    }
    if (o.kind === 'Circle') {
      requireGeometry(numbers.length === 3, 'Enter a center and radius.');
      return circle([x, y], z);
    }
    if (o.kind === 'Polygon') {
      requireGeometry(numbers.length >= 6 && numbers.length % 2 === 0, 'Enter at least three coordinate pairs.');
      return polygon(Array.from({ length: numbers.length / 2 }, (_, i) => [numbers[i * 2], numbers[i * 2 + 1]]));
    }
    requireGeometry(numbers.length === 4, 'Enter two coordinate pairs.');
    return linear(o.kind.toLowerCase() as 'line' | 'ray' | 'segment' | 'vector', [x, y], [z, w]);
  }

  return { read, intersectionPoints };
}

export function formatGeometry(value: Shape): string {
  const format = (n: number) => Number(n.toPrecision(7)).toString();
  if (value.kind === 'point') return '(' + value.at.map(format).join(', ') + ')';
  if (value.kind === 'result') return typeof value.value === 'number' ? format(value.value) : String(value.value);
  if (value.kind === 'circle') return 'Radius ' + format(value.radius);
  if (value.kind === 'polygon') return value.points.length + ' vertices';
  if (value.kind === 'paths' && value.area !== undefined) return 'Area ' + format(value.area);
  if (value.kind === 'segment' || value.kind === 'vector') return formatGeometry({ kind: 'point', at: add(value.b, mul(value.a, -1)) });
  if (value.kind === 'group') return value.shapes.length + ' objects';
  return value.kind[0].toUpperCase() + value.kind.slice(1);
}

