// Run with node --experimental-strip-types --test tests/graph-studio.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '../src/utils/graphMath.ts';
import { initialProject, readProject, createObject, kinds } from '../src/utils/graphProject.ts';

test('expressions preserve exponent precedence and support linked parameters', () => {
  assert.equal(compile('-x^2 + 2x + a', { a: 3 }, 'x')(4, 0), -5);
  assert.equal(compile('2^3^2', {})(0, 0), 512);
  const surface = compile('if(x < 0, abs(x), a*sin(pi/2) + y)', { a: 4 }, 'xy');
  assert.equal(surface(-3, 5), 3);
  assert.equal(surface(2, 5), 9);
  assert.equal(Number.isFinite(compile('1/x', {}, 'x')(0, 0)), false);
});

test('invalid input, undeclared variables and property access fail', () => {
  for (const expression of [
    'x+',
    'sin()',
    'foo',
    'window.alert(1)',
    'constructor',
    'x.y',
    'y',
    '1+'.repeat(100) + '2',
  ]) {
    assert.throws(() => compile(expression, {}, 'x'));
  }
});

test('both scenes and their camera settings round-trip', () => {
  const project = initialProject();
  for (const mode of ['2D', '3D']) {
    project[mode].objects = kinds(mode).map((kind, i) => createObject(kind, mode, i));
  }
  project['3D'].view.yaw = 2;
  project['2D'].sliders.a.value = 1.5;
  assert.deepEqual(readProject(JSON.stringify(project)), project);
});

test('invalid project state is rejected before rendering', () => {
  for (const corrupt of [
    (p) => (p.version = 2),
    (p) => (p['3D'].view.span = 0),
    (p) => (p['2D'].objects[0].kind = 'Sphere'),
    (p) => (p['2D'].objects[0].color = 'url(example)'),
    (p) => (p['2D'].sliders.a.step = 0),
    (p) => (p['2D'].sliders.a.type = 'text'),
  ]) {
    const project = initialProject();
    corrupt(project);
    assert.throws(() => readProject(JSON.stringify(project)));
  }
});

import { curve, contour } from '../src/utils/graphCurves.ts';
import { appearance, objectStyle } from '../src/utils/graphProject.ts';
test('polar and spatial curves accept parameters and respect dimensions', () => {
  const polar = curve({ ...createObject('Polar', '2D', 0), formula: 'a*cos(t)' }, { a: 4 }, 2);
  assert.deepEqual(polar(0), [4, 0]);
  const helix = createObject('Parametric', '3D', 0);
  assert.deepEqual(curve(helix, {}, 3)(0), [3, 0, 0]);
  assert.throws(() => curve(helix, {}, 2));
});
test('implicit plots find circle edges and reject invalid equations', () => {
  const world = (x, y) => [(x - 50) / 10, (y - 50) / 10];
  const circle = contour('x^2+y^2=9', {}, world, 100, 100);
  assert.ok(circle.d.includes('50.00,20.00'));
  assert.ok(circle.d.includes('80.00,50.00'));
  assert.throws(() => contour('x>2', {}, world, 100, 100));
});
test('older v1 files receive new defaults and invalid settings fail', () => {
  const p = initialProject();
  for (const k in appearance) delete p['2D'].view[k];
  for (const k in objectStyle) delete p['2D'].objects[0][k];
  const result = readProject(JSON.stringify(p));
  assert.equal(result['2D'].view.spacing, 0);
  assert.equal(result['2D'].objects[0].marker, 'Dot');
  result['3D'].objects[0].resolution = 100000;
  assert.throws(() => readProject(JSON.stringify(result)));
});

import { formatLabel, updateLabel, labelParts } from '../src/utils/graphLabels.ts';

test('selected label styling persists across edits and project reload', () => {
  const p = initialProject();
  const o = createObject('Label', '2D', 1);
  Object.assign(o, updateLabel(o, 'Area = 25'));
  Object.assign(o, formatLabel(o, 0, 4, 4));
  Object.assign(o, formatLabel(o, 0, 4, '#ff0022'));
  Object.assign(o, updateLabel(o, 'Area = 256'), { placed: true, labelX: 3, labelY: -1 });
  p['2D'].objects.push(o);
  const loaded = readProject(JSON.stringify(p))['2D'].objects[1];
  assert.equal(loaded.labelX, 3);
  const parts = labelParts(loaded, loaded.labelText);
  assert.deepEqual(
    parts.map((r) => [r.text, r.flags, r.color]),
    [
      ['Area', 5, '#ff0022'],
      [' = 256', 1, ''],
    ],
  );
  loaded.labelRuns[0].color = 'url(unsafe)';
  assert.throws(() => readProject(JSON.stringify({ ...p, '2D': { ...p['2D'], objects: [loaded] } })));
});

import { axisTicks, plotFrame, axisInterval } from '../src/utils/graphAxes.ts';
test('independent bounds give exact symmetric and offset frames', () => {
  const v = { ...initialProject()['2D'].view, span: 20, heightSpan: 30 };
  const frame = plotFrame(v, 1200, 600);
  assert.equal(frame.scale, frame.scaleY);
  assert.equal((frame.W / 2 - frame.pad) / frame.scale, 10);
  assert.equal((frame.H / 2 - frame.pad) / frame.scaleY, 15);
  const stretched = plotFrame({ ...v, equalUnits: false, x: 3 }, 1200, 600);
  assert.equal(3 - (stretched.W / 2 - stretched.pad) / stretched.scale, -7);
  assert.equal(3 + (stretched.W / 2 - stretched.pad) / stretched.scale, 13);
  assert.notEqual(stretched.scale, stretched.scaleY);
});
test('tick intervals and numbering are independent and bounded', () => {
  const ticks = axisTicks(0, 20, 1, 2);
  assert.equal(ticks.length, 21);
  assert.deepEqual(
    ticks.filter((t) => t.numbered).map((t) => t.value),
    [-10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10],
  );
  assert.equal(axisTicks(1, 3, 0.1, 2).length, 31);
  assert.equal(axisInterval(20, 0.5, 30), 0.5);
  assert.ok(axisInterval(20, 1e-10, 30) > 0.01);
});
