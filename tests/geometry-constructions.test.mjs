import test from 'node:test';
import assert from 'node:assert/strict';
import { createObject, initialProject, readProject } from '../src/utils/graphProject.ts';
import { objectFunctions, resolveGeometry } from '../src/utils/geometryScene.ts';
import { solveGeometryConstraints } from '../src/utils/geometryConstraints.ts';
import { tools } from '../src/utils/geometryTools.ts';

const box = { xMin: -10, xMax: 10, yMin: -10, yMax: 10 };
const make = (id, kind, formula) => ({ ...createObject(kind, '2D', 0), id, formula });
const point = (id, x, y) => make(id, 'Point', x + ', ' + y);
const construct = (id, operation, inputs = [], parameters = []) =>
  make(id, 'Construction', JSON.stringify({ operation, inputs, parameters }));
const evaluate = (objects, constants = {}) =>
  resolveGeometry(objects, constants, objectFunctions(objects, constants), box);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' differs from ' + b);

test('ID-based constructions update through hidden parents, recover from undefined inputs, and round-trip', () => {
  const a = point('a', 0, 0), b = point('b', 4, 0), c = point('c', 0, 3);
  const outer = construct('outer', 'Circumcircle', ['a', 'b', 'c']);
  const center = construct('center', 'Center', ['outer']);
  const p = initialProject();
  p['2D'].objects = [center, outer, { ...a, visible: false, name: 'renamed' }, b, c];
  const saved = readProject(JSON.stringify(p));
  assert.deepEqual(evaluate(saved['2D'].objects).read('center').value.at, [2, 1.5]);
  assert.match(evaluate([center, outer, a, b]).read('center').error, /removed/);
  assert.match(evaluate([center, outer, a, b, point('c', 2, 0)]).read('center').error, /collinear/);
  assert.deepEqual(evaluate([center, outer, a, b, point('c', 0, 6)]).read('center').value.at, [2, 3]);
});

test('legacy midpoint and segment references interoperate with constructed points and reject cycles', () => {
  const a = point('a', 0, 0), b = construct('b', 'Coordinate point', [], ['6', '2']);
  const segment = make('s', 'Segment', 'a; b');
  const m = make('m', 'Midpoint', 's');
  assert.deepEqual(evaluate([a, b, segment, m]).read('m').value.at, [3, 1]);
  assert.match(evaluate([a, make('b', 'Midpoint', 'm; a'), segment, m]).read('m').error, /Circular/);
});

test('rectangle booleans preserve area and nested differences produce holes', () => {
  const a = make('a', 'Polygon', '0,0;4,0;4,4;0,4');
  const b = make('b', 'Polygon', '2,0;6,0;6,4;2,4');
  const inner = make('inner', 'Polygon', '1,1;3,1;3,3;1,3');
  for (const [operation, other, expected] of [
    ['Union', b, 24], ['Region intersection', b, 8], ['Difference', b, 8],
    ['Symmetric difference', b, 16], ['Difference', inner, 12],
  ]) {
    const result = evaluate([a, other, construct('r', operation, ['a', other.id])]).read('r').value;
    close(result.area, expected);
    if (other === inner) assert.equal(result.paths.length, 2);
  }
});

test('connected constraints move free parents together and honor locked input', () => {
  const a = { ...point('a', 0, 0), locked: true }, b = point('b', 3, 2);
  const line = construct('line', 'Line through two points', ['a', 'b']);
  const horizontal = construct('horizontal', 'Horizontal constraint', ['line']);
  const fixed = construct('fixed', 'Fixed distance constraint', ['a', 'b'], ['3']);
  const items = [a, b, line, horizontal, fixed];
  const solved = solveGeometryConstraints(items, {}, {}, box, undefined, 'fixed');
  assert.equal(solved[0].formula, a.formula);
  close(evaluate(solved).read('b').value.at[0], 3);
  close(evaluate(solved).read('b').value.at[1], 0);
  const drag = solveGeometryConstraints(solved, {}, {}, box, { id: 'b', position: [4, 1] });
  assert.equal(evaluate(drag).read('fixed').value.value, 'Satisfied');
  assert.equal(evaluate(drag).read('horizontal').value.value, 'Satisfied');
});

test('sampled locus reevaluates named functions with each slider value', () => {
  const f = make('f', 'Function', 'f(x)=x+a');
  const driven = make('p', 'Dependent Point', 'a, f(a)');
  const locus = construct('locus', 'Locus', ['p'], ['a', '-2', '2']);
  const shape = evaluate([f, driven, locus], { a: 0 }).read('locus').value;
  assert.deepEqual(shape.at(1.5), [1.5, 3]);
  assert.deepEqual(shape.at(-2), [-2, -4]);
});

test('ray and circle intersections respect direction and persisted search bounds', () => {
  const p = point('p', 0, 0), q = point('q', 1, 0);
  const r = construct('ray', 'Ray', ['p', 'q']);
  const c = make('c', 'Circle', '0,0,2');
  const hit = { ...make('hit', 'Intersection', 'ray; c; 0'), domain: '-10, 10, -10, 10' };
  const geometry = evaluate([p, q, r, c, hit]);
  assert.deepEqual(geometry.intersectionPoints('ray', 'c'), [[2, 0]]);
  assert.deepEqual(geometry.read('hit').value.at, [2, 0]);
});

test('all registered construction tools expose complete defaults and calculation handlers', () => {
  for (const [name, tool] of Object.entries(tools)) {
    assert.ok(tool.category && tool.parameters.every(([label, value]) => label && value !== undefined), name);
    assert.equal(typeof tool.calculate, 'function');
  }
});


test('area-weighted centroids and reflex polygon angles remain dynamic', () => {
  const l = make('l', 'Polygon', '0,0; 4,0; 4,1; 1,1; 1,4; 0,4');
  const m = construct('m', 'Polygon centroid', ['l']);
  const angles = construct('angles', 'Interior angles', ['l']);
  const geometry = evaluate([l, m, angles]);
  const center = geometry.read('m').value.at;
  close(center[0], 19 / 14);
  close(center[1], 19 / 14);
  assert.ok(geometry.read('angles').value.shapes.some((s) => s.value === '270.00°'));
});

test('conic fitting, affine transforms, and singular matrix collapse return typed geometry', () => {
  const sites = [[2, 0], [0, 1], [-2, 0], [0, -1], [Math.SQRT2, Math.SQRT1_2]]
    .map(([x, y], i) => point('p' + i, x, y));
  const fitted = construct('ellipse', 'Conic through five points', sites.map((p) => p.id));
  const source = make('c', 'Circle', '0,0,2');
  const stretched = construct('stretched', 'Matrix transformation', ['c'], ['2', '0', '0', '1', '1', '2']);
  const flattened = construct('flattened', 'Matrix transformation', ['stretched'], ['1', '0', '0', '0', '0', '0']);
  const g = evaluate([...sites, fitted, source, stretched, flattened]);
  const ellipse = g.read('ellipse').value;
  assert.equal(ellipse.conic, 'ellipse');
  close(ellipse.a, 2);
  close(ellipse.b, 1);
  assert.deepEqual(g.read('stretched').value.center, [1, 2]);
  assert.equal(g.read('flattened').value.kind, 'segment');
});

test('undefined relationship results and incompatible locked constraints are handled explicitly', () => {
  const a = { ...point('a', 0, 0), locked: true }, b = { ...point('b', 1, 0), locked: true };
  const child = construct('child', 'Center', ['removed']);
  const defined = construct('defined', 'Is defined', ['child']);
  assert.equal(evaluate([child, defined]).read('defined').value.value, false);
  const forced = construct('free', 'Fixed distance constraint', ['a', 'b'], ['3']);
  assert.throws(() => solveGeometryConstraints([a, b, forced], {}, {}, box, undefined, 'free'), /conflict/);
});


test('boundary-only polygon intersections retain the common edge and zero area', () => {
  const a = make('a', 'Polygon', '0,0;2,0;2,2;0,2');
  const b = make('b', 'Polygon', '2,0;4,0;4,2;2,2');
  const intersection = construct('r', 'Region intersection', ['a', 'b']);
  const shape = evaluate([a, b, intersection]).read('r').value;
  assert.equal(shape.area, 0);
  assert.deepEqual(shape.paths, [[[2, 0], [2, 2]]]);
});

