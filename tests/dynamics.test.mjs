import test from 'node:test';
import assert from 'node:assert/strict';
import { compileDynExpr } from '../src/utils/dynamicsCompiler.ts';
import { DYNAMICAL_PRESETS } from '../src/utils/dynamicsPresets.ts';
import {
  analyzeEquilibria,
  computeBasinOfAttraction,
  computeBifurcation,
  computeLyapunovSpectrum,
  computePoincare,
  computeRecurrencePlot,
  estimateDimensionsAndSpectrum,
  estimateLyapunov,
  iterateDiscreteMap,
  solveOdeSystem,
} from '../src/utils/dynamicsSolvers.ts';

test('dynamicsCompiler supports N-D variables, independent t, and rejects unsafe input', () => {
  const fn = compileDynExpr('gamma*cos(omega*t) - alpha*x1 + if(x4 < 0, -x4, x4)', ['x1', 'x2', 'x3', 'x4'], ['gamma', 'omega', 'alpha'], 't');
  const val = fn(Float64Array.from([2, 0, 0, -3]), 0, Float64Array.from([1.5, 2, 0.5]));
  assert.ok(Math.abs(val - 3.5) < 1e-9);

  for (const bad of ['', 'window.location', 'x1.toString', 'unknownVar + 1', 'sin()']) {
    assert.throws(() => compileDynExpr(bad, ['x1'], [], 't'));
  }
});

test('all 6 ODE solvers integrate harmonic oscillator and Verlet warns on non-separable ODE', () => {
  for (const solver of ['Euler', 'RK2', 'RK4', 'RK45', 'Verlet', 'Implicit']) {
    const res = solveOdeSystem({
      equations: ['v', '-x'],
      varNames: ['x', 'v'],
      paramNames: [],
      paramValues: [],
      initial: [1, 0],
      solver,
      t0: 0,
      tEnd: 2 * Math.PI,
      dt: 0.02,
      tol: 1e-6,
    });
    assert.equal(res.diverged, false, `${solver} diverged`);
    assert.ok(res.count > 100, `${solver} count too small`);
    const lastX = res.states[(res.count - 1) * 2];
    assert.ok(Math.abs(lastX - 1) < (solver === 'Euler' || solver === 'Implicit' ? 0.35 : 0.05), `${solver} accuracy`);
  }

  const nonSep = solveOdeSystem({
    equations: ['sigma*(y - x)', 'x*(rho - z) - y', 'x*y - beta*z'],
    varNames: ['x', 'y', 'z'],
    paramNames: ['sigma', 'rho', 'beta'],
    paramValues: [10, 28, 2.667],
    initial: [1, 1, 1],
    solver: 'Verlet',
    t0: 0,
    tEnd: 1,
    dt: 0.01,
    tol: 1e-6,
  });
  assert.equal(nonSep.solverUsed, 'RK4');
  assert.ok(nonSep.warning?.includes('Verlet'));
});

test('all 14 built-in presets run without error', () => {
  assert.equal(DYNAMICAL_PRESETS.length, 14);
  for (const p of DYNAMICAL_PRESETS) {
    if (p.kind === 'ode') {
      const res = solveOdeSystem({
        equations: p.equations,
        varNames: p.varNames,
        paramNames: p.params.map((x) => x.name),
        paramValues: p.params.map((x) => x.value),
        initial: p.initial,
        solver: p.solver,
        t0: 0,
        tEnd: 1,
        dt: p.dt,
        tol: p.tol,
      });
      assert.ok(res.count > 5, `${p.id} failed`);
      assert.equal(res.diverged, false, `${p.id} diverged`);
    } else {
      const res = iterateDiscreteMap({
        equations: p.equations,
        varNames: p.varNames,
        paramNames: p.params.map((x) => x.name),
        paramValues: p.params.map((x) => x.value),
        initial: p.initial,
        iterations: 50,
        transient: 10,
      });
      assert.ok(res.count > 10, `${p.id} failed`);
      assert.equal(res.diverged, false, `${p.id} diverged`);
    }
  }
});

test('discrete map detects fixed points, period-2 cycles, and cobweb data', () => {
  const fixed = iterateDiscreteMap({
    equations: ['r*x*(1 - x)'],
    varNames: ['x'],
    paramNames: ['r'],
    paramValues: [2.5],
    initial: [0.2],
    iterations: 80,
    transient: 20,
  });
  assert.equal(fixed.period, 1);
  assert.ok(Math.abs((fixed.fixedPoint ?? 0) - 0.6) < 1e-3);
  assert.ok(fixed.cobweb.length > 10);

  const period2 = iterateDiscreteMap({
    equations: ['r*x*(1 - x)'],
    varNames: ['x'],
    paramNames: ['r'],
    paramValues: [3.2],
    initial: [0.2],
    iterations: 120,
    transient: 40,
  });
  assert.equal(period2.period, 2);
});

test('chaos & stability analyzers compute bifurcation, Lyapunov, Poincare, equilibria, basin, dimensions, and recurrence', () => {
  const bif = computeBifurcation({
    kind: 'map',
    equations: ['r*x*(1 - x)'],
    varNames: ['x'],
    paramNames: ['r'],
    paramValues: [3.5],
    initial: [0.2],
    sweepParamIndex: 0,
    pMin: 2.5,
    pMax: 3.9,
    resolution: 30,
    targetVarIndex: 0,
    iterations: 60,
    transient: 30,
  });
  assert.ok(bif.count > 100);

  const lorenz = DYNAMICAL_PRESETS[0];
  const lorenzRun = solveOdeSystem({
    equations: lorenz.equations,
    varNames: lorenz.varNames,
    paramNames: lorenz.params.map((p) => p.name),
    paramValues: lorenz.params.map((p) => p.value),
    initial: lorenz.initial,
    solver: 'RK4',
    t0: 0,
    tEnd: 15,
    dt: 0.01,
    tol: 1e-6,
  });

  const lyap = estimateLyapunov({
    equations: lorenz.equations,
    varNames: lorenz.varNames,
    paramNames: lorenz.params.map((p) => p.name),
    paramValues: lorenz.params.map((p) => p.value),
    initial: lorenz.initial,
    t0: 0,
    tEnd: 15,
    dt: 0.01,
    perturbation: 1e-6,
    renormSteps: 10,
    transientTime: 2,
  });
  assert.ok(lyap.largest > 0.2, `Expected positive Lorenz Lyapunov, got ${lyap.largest}`);

  const spec = computeLyapunovSpectrum({
    equations: lorenz.equations,
    varNames: lorenz.varNames,
    paramNames: lorenz.params.map((p) => p.name),
    paramValues: lorenz.params.map((p) => p.value),
    initial: lorenz.initial,
    t0: 0,
    tEnd: 8,
    dt: 0.01,
  });
  assert.equal(spec.spectrum.length, 3);
  assert.ok(spec.kaplanYorkeDim > 1);

  const poinc = computePoincare({
    states: lorenzRun.states,
    dim: 3,
    count: lorenzRun.count,
    sectionVar: 2,
    sectionValue: 25,
    direction: 'both',
    transientFraction: 0.1,
    uVar: 0,
    vVar: 1,
  });
  assert.ok(poinc.crossingCount > 2);

  const eqs = analyzeEquilibria({
    equations: ['v', '-x - 0.3*v'],
    varNames: ['x', 'v'],
    paramNames: [],
    paramValues: [],
    initial: [1, 0],
  });
  assert.ok(eqs.length >= 1);
  assert.equal(eqs[0].classification, 'Stable Spiral');

  const basin = computeBasinOfAttraction({
    equations: ['v', '-0.3*v + x - x^3'],
    varNames: ['x', 'v'],
    paramNames: [],
    paramValues: [],
    baseState: [0, 0],
    projection: [0, 1, -1],
    bounds: { cx: 0, cy: 0, radius: 2 },
  });
  assert.ok(basin.attractorCount >= 2);

  const dimSpec = estimateDimensionsAndSpectrum({
    states: lorenzRun.states,
    times: lorenzRun.times,
    dim: 3,
    count: lorenzRun.count,
    varIdx: 0,
  });
  assert.ok(dimSpec.boxDim > 0);
  assert.ok(dimSpec.mags.length > 10);

  const rec = computeRecurrencePlot({
    states: lorenzRun.states,
    dim: 3,
    count: lorenzRun.count,
  });
  assert.ok(rec.size >= 16);
  assert.ok(rec.recurrenceRate > 0 && rec.recurrenceRate <= 1);
});
