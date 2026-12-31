import { compile } from './graphMath.ts';
import { dependencies, type Definition, readDefinition, resolveGeometry } from './geometryScene.ts';
import { constraintResiduals } from './geometryTools.ts';
import { requireGeometry, type Point2 } from './geometryPrimitives.ts';
import type { GraphObject } from './graphProject.ts';
import type { CustomFns } from './graphIntersections.ts';

type Bounds = Parameters<typeof resolveGeometry>[3];
type Driver = { id: string; position: Point2 };

function numericPoint(o: GraphObject): Point2 | undefined {
  try {
    const values = o.kind === 'Point' ? o.formula.split(',')
      : o.kind === 'Construction' && readDefinition(o.formula).operation === 'Coordinate point'
        ? readDefinition(o.formula).parameters : [];
    if (values.length === 2 && values.every((v) => v.trim() && Number.isFinite(Number(v)))) {
      return [Number(values[0]), Number(values[1])];
    }
  } catch { /* Malformed object definitions are handled by the resolver. */ }
}

function setPoint(o: GraphObject, x: number, y: number) {
  const parameters = [String(x), String(y)];
  return { ...o, formula: o.kind === 'Point' ? parameters.join(', ') : JSON.stringify({ ...readDefinition(o.formula), parameters }) };
}

export function solveGeometryConstraints(
  objects: GraphObject[],
  constants: Record<string, number>,
  functions: CustomFns,
  bounds: Bounds,
  driver?: Driver,
  addedId?: string,
): GraphObject[] | undefined {
  const byId = new Map(objects.map((o) => [o.id, o]));
  const constraints: { id: string; definition: Definition; parents: Set<string>; residual: (s: ReturnType<typeof shapeInputs>, n: number[]) => number[] }[] = [];
  for (const o of objects) {
    if (o.kind !== 'Construction') continue;
    try {
      const definition = readDefinition(o.formula), residual = constraintResiduals[definition.operation];
      if (!residual) continue;
      const parents = new Set<string>();
      const queue = [...definition.inputs];
      while (queue.length) {
        const id = queue.pop()!;
        if (parents.has(id)) continue;
        parents.add(id);
        const parent = byId.get(id);
        if (parent) queue.push(...dependencies(parent, objects));
      }
      constraints.push({ id: o.id, definition, parents, residual });
    } catch { /* Ignore malformed definitions outside the active component. */ }
  }

  const active = new Set<typeof constraints[number]>();
  const connected = new Set(driver ? [driver.id] : []);
  if (addedId) {
    const added = constraints.find((constraint) => constraint.id === addedId);
    if (added) {
      active.add(added);
      added.parents.forEach((id) => connected.add(id));
    }
  }
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const constraint of constraints) {
      if (active.has(constraint) || ![...constraint.parents].some((id) => connected.has(id))) continue;
      active.add(constraint);
      constraint.parents.forEach((id) => connected.add(id));
      expanded = true;
    }
  }
  if (!active.size) return undefined;

  const movable = objects.flatMap((o) => {
    if (o.locked || !connected.has(o.id)) return [];
    const p = numericPoint(o);
    return p ? [{ id: o.id, p }] : [];
  });
  const lookup = new Map(movable.map((o, i) => [o.id, i * 2]));
  const original = movable.flatMap(({ p }) => p);
  const driven = driver ? lookup.get(driver.id) : undefined;
  const goal = [...original];
  if (driven !== undefined && driver) [goal[driven], goal[driven + 1]] = driver.position;
  const definitions = [...active].map(({ definition, residual }) => ({
    inputs: definition.inputs,
    residual,
    params: definition.parameters.map((p) => compile(p, constants, '', functions)(0, 0)),
  }));

  function materialize(values: number[]) {
    return objects.map((o) => {
      const i = lookup.get(o.id);
      return i === undefined ? o : setPoint(o, values[i], values[i + 1]);
    });
  }
  function valuesAt(values: number[]) {
    const resolution = resolveGeometry(materialize(values), constants, functions, bounds);
    return definitions.flatMap(({ inputs, residual, params }) => residual(shapeInputs(inputs, resolution), params));
  }
  const atStart = valuesAt(original);
  requireGeometry(atStart.every(Number.isFinite), 'A constraint has undefined inputs.');
  if (!original.length) {
    requireGeometry(Math.hypot(...atStart) < 1e-6, 'The constraints conflict with locked or fixed inputs.');
    return objects;
  }

  const combined = (x: number[]) => [
    ...valuesAt(x),
    ...x.map((n, i) => (n - goal[i]) * (i === driven || i === (driven ?? -2) + 1 ? 1e-4 : 1e-6)),
  ];
  let x = [...goal], residual: number[];
  try { residual = combined(x); } catch { x = [...original]; residual = combined(x); }
  let cost = Math.hypot(...residual), damping = 1e-7;
  for (let attempt = 0; attempt < 28 && cost > 1e-9; attempt++) {
    const columns = x.map((value, i) => {
      const h = Math.max(1e-6, Math.abs(value) * 1e-7);
      const perturbed = [...x];
      perturbed[i] += h;
      const next = combined(perturbed);
      return next.map((n, j) => (n - residual[j]) / h);
    });
    const dot = (a: number[], b: number[]) => a.reduce((sum, n, i) => sum + n*b[i], 0);
    const matrix = columns.map((a, i) => [...columns.map((b, j) => dot(a, b) + (i === j ? damping : 0)), -dot(a, residual)]);
    const step = solveLinearSystem(matrix);
    const candidate = x.map((n, i) => n + step[i]);
    let next: number[];
    try { next = combined(candidate); } catch { damping *= 10; continue; }
    const nextCost = Math.hypot(...next);
    if (nextCost < cost) {
      x = candidate;
      residual = next;
      cost = nextCost;
      damping = Math.max(1e-12, damping / 3);
    } else damping *= 10;
  }
  requireGeometry(Math.hypot(...valuesAt(x)) <= 5e-6, 'The connected constraints cannot be satisfied from this configuration.');
  return materialize(x);
}

function shapeInputs(ids: string[], resolution: ReturnType<typeof resolveGeometry>) {
  return ids.map((id) => {
    const { value, error } = resolution.read(id);
    requireGeometry(value, error ?? 'Undefined constraint input.');
    return value;
  });
}

function solveLinearSystem(rows: number[][]) {
  const n = rows.length;
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(rows[j][i]) > Math.abs(rows[pivot][i])) pivot = j;
    [rows[i], rows[pivot]] = [rows[pivot], rows[i]];
    const diagonal = rows[i][i];
    for (let k = i; k <= n; k++) rows[i][k] /= diagonal;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const factor = rows[j][i];
      for (let k = i; k <= n; k++) rows[j][k] -= factor * rows[i][k];
    }
  }
  return rows.map((row) => row[n]);
}

