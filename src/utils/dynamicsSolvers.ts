import { compileSystem, type CompiledDynExpr } from './dynamicsCompiler.ts';
import type { OdeSolverId } from './dynamicsPresets.ts';

const DIVERGE_LIMIT = 1e7;
const MAX_ODE_OUTPUT_POINTS = 25000;

export interface OdeRunConfig {
  equations: string[];
  varNames: string[];
  paramNames: string[];
  paramValues: number[];
  initial: number[];
  solver: OdeSolverId;
  t0: number;
  tEnd: number;
  dt: number;
  tol: number;
  maxSteps?: number;
}

export interface OdeRunResult {
  times: Float64Array;
  states: Float64Array; // flat [step * dim + i]
  speeds: Float64Array; // ||dX/dt|| at each output point
  dim: number;
  count: number;
  solverUsed: OdeSolverId;
  warning?: string;
  diverged: boolean;
}

function evalRhs(
  rhs: CompiledDynExpr[],
  state: Float64Array,
  t: number,
  params: Float64Array,
  out: Float64Array,
): boolean {
  for (let i = 0; i < rhs.length; i++) {
    const v = rhs[i](state, t, params);
    if (!Number.isFinite(v) || Math.abs(v) > DIVERGE_LIMIT) return false;
    out[i] = v;
  }
  return true;
}

function vecNorm(arr: Float64Array): number {
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i] * arr[i];
  return Math.sqrt(s);
}

// Detect separable 2nd-order mechanical pairs (q_i, v_i) where eq[q_i] is literally v_i
function detectVerletPairs(equations: string[], varNames: string[]): Array<[number, number]> | null {
  if (varNames.length % 2 !== 0) return null;
  const pairs: Array<[number, number]> = [];
  const used = new Set<number>();
  for (let i = 0; i < varNames.length; i++) {
    if (used.has(i)) continue;
    const eq = equations[i].trim();
    const vIdx = varNames.indexOf(eq);
    if (vIdx >= 0 && vIdx !== i && !used.has(vIdx)) {
      pairs.push([i, vIdx]);
      used.add(i);
      used.add(vIdx);
    }
  }
  return pairs.length * 2 === varNames.length ? pairs : null;
}

// Dormand-Prince RK45 coefficients
const DP_C = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
const DP_A = [
  [],
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const DP_E = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];

export function solveOdeSystem(cfg: OdeRunConfig): OdeRunResult {
  const dim = cfg.varNames.length;
  const rhs = compileSystem(cfg.equations, cfg.varNames, cfg.paramNames, 't');
  const params = Float64Array.from(cfg.paramValues);
  const t0 = cfg.t0;
  const tEnd = Math.max(t0 + 1e-4, cfg.tEnd);
  const totalSpan = tEnd - t0;

  let dtOut = Math.max(1e-5, cfg.dt);
  const estPoints = Math.ceil(totalSpan / dtOut) + 1;
  if (estPoints > MAX_ODE_OUTPUT_POINTS) {
    dtOut = totalSpan / (MAX_ODE_OUTPUT_POINTS - 1);
  }
  const targetCount = Math.min(MAX_ODE_OUTPUT_POINTS, Math.floor(totalSpan / dtOut) + 1);

  const times = new Float64Array(targetCount);
  const states = new Float64Array(targetCount * dim);
  const speeds = new Float64Array(targetCount);

  let solverUsed: OdeSolverId = cfg.solver;
  let warning: string | undefined;
  let verletPairs: Array<[number, number]> | null = null;
  if (solverUsed === 'Verlet') {
    verletPairs = detectVerletPairs(cfg.equations, cfg.varNames);
    if (!verletPairs) {
      solverUsed = 'RK4';
      warning = 'Verlet requires separable (q, v) pairs; fell back to RK4.';
    }
  }

  const y = Float64Array.from(cfg.initial);
  const dy = new Float64Array(dim);
  if (!evalRhs(rhs, y, t0, params, dy)) {
    return { times: new Float64Array([t0]), states: y, speeds: new Float64Array([0]), dim, count: 1, solverUsed, warning: 'Invalid initial state.', diverged: true };
  }

  const writeSample = (idx: number, tVal: number, vec: Float64Array, spd: number) => {
    times[idx] = tVal;
    speeds[idx] = spd;
    states.set(vec, idx * dim);
  };

  writeSample(0, t0, y, vecNorm(dy));
  let sampleIdx = 1;
  let diverged = false;

  if (solverUsed === 'RK45') {
    const tol = Math.max(1e-10, Math.min(1e-1, cfg.tol || 1e-6));
    const maxInternalSteps = cfg.maxSteps ?? 120000;
    const k = Array.from({ length: 7 }, () => new Float64Array(dim));
    const yPrev = new Float64Array(dim);
    const yNext = new Float64Array(dim);
    const yTmp = new Float64Array(dim);
    const errVec = new Float64Array(dim);

    let t = t0;
    let h = Math.min(dtOut, Math.max(1e-5, totalSpan / 200));
    k[0].set(dy);
    let internal = 0;

    while (t < tEnd - 1e-12 && sampleIdx < targetCount && internal < maxInternalSteps) {
      internal++;
      if (t + h > tEnd) h = tEnd - t;

      let ok = true;
      for (let s = 1; s <= 6; s++) {
        for (let i = 0; i < dim; i++) {
          let acc = 0;
          for (let j = 0; j < s; j++) acc += DP_A[s][j] * k[j][i];
          yTmp[i] = y[i] + h * acc;
        }
        if (!evalRhs(rhs, yTmp, t + DP_C[s] * h, params, k[s])) {
          ok = false;
          break;
        }
      }

      if (!ok) {
        h *= 0.5;
        if (h < 1e-9) {
          diverged = true;
          break;
        }
        continue;
      }

      let errNorm = 0;
      for (let i = 0; i < dim; i++) {
        yNext[i] = y[i] + h * (DP_A[6][0] * k[0][i] + DP_A[6][2] * k[2][i] + DP_A[6][3] * k[3][i] + DP_A[6][4] * k[4][i] + DP_A[6][5] * k[5][i]);
        let e = 0;
        for (let s = 0; s <= 6; s++) e += DP_E[s] * k[s][i];
        errVec[i] = h * e;
        const sc = tol * (1 + Math.max(Math.abs(y[i]), Math.abs(yNext[i])));
        const r = errVec[i] / sc;
        errNorm += r * r;
      }
      errNorm = Math.sqrt(errNorm / dim);

      if (errNorm <= 1 || h <= 1e-8) {
        yPrev.set(y);
        const tPrev = t;
        const tNext = t + h;
        // Cubic Hermite dense-output interpolation onto uniform dtOut grid
        while (sampleIdx < targetCount && t0 + sampleIdx * dtOut <= tNext + 1e-11) {
          const ts = t0 + sampleIdx * dtOut;
          const theta = Math.max(0, Math.min(1, (ts - tPrev) / h));
          const th2 = theta * theta;
          const th3 = th2 * theta;
          const h00 = 2 * th3 - 3 * th2 + 1;
          const h10 = th3 - 2 * th2 + theta;
          const h01 = -2 * th3 + 3 * th2;
          const h11 = th3 - th2;
          for (let i = 0; i < dim; i++) {
            yTmp[i] = h00 * yPrev[i] + h10 * h * k[0][i] + h01 * yNext[i] + h11 * h * k[6][i];
          }
          evalRhs(rhs, yTmp, ts, params, dy);
          writeSample(sampleIdx, ts, yTmp, vecNorm(dy));
          sampleIdx++;
        }
        y.set(yNext);
        t = tNext;
        k[0].set(k[6]);
        if (y.some((v) => !Number.isFinite(v) || Math.abs(v) > DIVERGE_LIMIT)) {
          diverged = true;
          break;
        }
      }

      const factor = errNorm === 0 ? 2.5 : 0.9 * Math.pow(errNorm, -0.2);
      h = Math.max(1e-8, Math.min(totalSpan / 10, h * Math.max(0.2, Math.min(3.0, factor))));
    }
  } else {
    // Fixed-step solvers: Euler, RK2, RK4, Verlet, Implicit
    const k1 = new Float64Array(dim);
    const k2 = new Float64Array(dim);
    const k3 = new Float64Array(dim);
    const k4 = new Float64Array(dim);
    const tmp = new Float64Array(dim);
    const a0 = new Float64Array(dim);
    const a1 = new Float64Array(dim);
    const jac = solverUsed === 'Implicit' ? new Float64Array(dim * dim) : null;
    const fVal = solverUsed === 'Implicit' ? new Float64Array(dim) : null;
    const fPert = solverUsed === 'Implicit' ? new Float64Array(dim) : null;

    const h = dtOut;
    for (let step = 1; step < targetCount; step++) {
      const t = t0 + (step - 1) * h;

      if (solverUsed === 'Euler') {
        if (!evalRhs(rhs, y, t, params, k1)) { diverged = true; break; }
        for (let i = 0; i < dim; i++) y[i] += h * k1[i];
      } else if (solverUsed === 'RK2') {
        if (!evalRhs(rhs, y, t, params, k1)) { diverged = true; break; }
        for (let i = 0; i < dim; i++) tmp[i] = y[i] + 0.5 * h * k1[i];
        if (!evalRhs(rhs, tmp, t + 0.5 * h, params, k2)) { diverged = true; break; }
        for (let i = 0; i < dim; i++) y[i] += h * k2[i];
      } else if (solverUsed === 'RK4') {
        if (!evalRhs(rhs, y, t, params, k1)) { diverged = true; break; }
        for (let i = 0; i < dim; i++) tmp[i] = y[i] + 0.5 * h * k1[i];
        if (!evalRhs(rhs, tmp, t + 0.5 * h, params, k2)) { diverged = true; break; }
        for (let i = 0; i < dim; i++) tmp[i] = y[i] + 0.5 * h * k2[i];
        if (!evalRhs(rhs, tmp, t + 0.5 * h, params, k3)) { diverged = true; break; }
        for (let i = 0; i < dim; i++) tmp[i] = y[i] + h * k3[i];
        if (!evalRhs(rhs, tmp, t + h, params, k4)) { diverged = true; break; }
        for (let i = 0; i < dim; i++) y[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
      } else if (solverUsed === 'Verlet' && verletPairs) {
        if (!evalRhs(rhs, y, t, params, a0)) { diverged = true; break; }
        for (const [qIdx, vIdx] of verletPairs) {
          y[qIdx] += h * y[vIdx] + 0.5 * h * h * a0[vIdx];
        }
        if (!evalRhs(rhs, y, t + h, params, a1)) { diverged = true; break; }
        for (const [, vIdx] of verletPairs) {
          y[vIdx] += 0.5 * h * (a0[vIdx] + a1[vIdx]);
        }
      } else if (solverUsed === 'Implicit' && jac && fVal && fPert) {
        // Backward Euler: solve G(y_next) = y_next - y_curr - h * F(y_next, t+h) = 0
        tmp.set(y);
        const tNext = t + h;
        for (let iter = 0; iter < 6; iter++) {
          if (!evalRhs(rhs, tmp, tNext, params, fVal)) { diverged = true; break; }
          let resNorm = 0;
          for (let i = 0; i < dim; i++) {
            k1[i] = tmp[i] - y[i] - h * fVal[i];
            resNorm += k1[i] * k1[i];
          }
          if (Math.sqrt(resNorm) < 1e-8) break;
          // Numerical Jacobian I - h * J
          for (let j = 0; j < dim; j++) {
            const orig = tmp[j];
            const eps = 1e-6 * Math.max(1, Math.abs(orig));
            tmp[j] = orig + eps;
            evalRhs(rhs, tmp, tNext, params, fPert);
            tmp[j] = orig;
            for (let i = 0; i < dim; i++) {
              jac[i * dim + j] = (i === j ? 1 : 0) - h * ((fPert[i] - fVal[i]) / eps);
            }
          }
          const delta = solveLinearSystem(jac, k1, dim);
          if (!delta) break;
          for (let i = 0; i < dim; i++) tmp[i] -= delta[i];
        }
        if (diverged) break;
        y.set(tmp);
      }

      if (!evalRhs(rhs, y, t + h, params, dy) || y.some((v) => !Number.isFinite(v) || Math.abs(v) > DIVERGE_LIMIT)) {
        diverged = true;
        break;
      }
      writeSample(step, t + h, y, vecNorm(dy));
      sampleIdx++;
    }
  }

  return {
    times: times.subarray(0, sampleIdx),
    states: states.subarray(0, sampleIdx * dim),
    speeds: speeds.subarray(0, sampleIdx),
    dim,
    count: sampleIdx,
    solverUsed,
    warning: diverged ? 'Trajectory diverged (overflow/singularity stopped integration).' : warning,
    diverged,
  };
}

function solveLinearSystem(A: Float64Array, b: Float64Array, n: number): Float64Array | null {
  const M = new Float64Array(A);
  const x = new Float64Array(b);
  for (let i = 0; i < n; i++) {
    let pivot = i;
    let maxVal = Math.abs(M[i * n + i]);
    for (let r = i + 1; r < n; r++) {
      const v = Math.abs(M[r * n + i]);
      if (v > maxVal) {
        maxVal = v;
        pivot = r;
      }
    }
    if (maxVal < 1e-12) return null;
    if (pivot !== i) {
      for (let c = i; c < n; c++) {
        const tmp = M[i * n + c];
        M[i * n + c] = M[pivot * n + c];
        M[pivot * n + c] = tmp;
      }
      const tx = x[i];
      x[i] = x[pivot];
      x[pivot] = tx;
    }
    const diag = M[i * n + i];
    for (let r = i + 1; r < n; r++) {
      const factor = M[r * n + i] / diag;
      for (let c = i; c < n; c++) M[r * n + c] -= factor * M[i * n + c];
      x[r] -= factor * x[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = x[i];
    for (let c = i + 1; c < n; c++) s -= M[i * n + c] * x[c];
    x[i] = s / M[i * n + i];
  }
  return x;
}

export interface DiscreteMapResult {
  states: Float64Array; // flat [step * dim + i]
  count: number;
  dim: number;
  cobweb: Float64Array; // for 1D maps: [x0,y0, x1,y1, ...]
  curveX: Float64Array;
  curveY: Float64Array;
  fixedPoint: number | null;
  period: number | null;
  diverged: boolean;
}

export function iterateDiscreteMap(cfg: {
  equations: string[];
  varNames: string[];
  paramNames: string[];
  paramValues: number[];
  initial: number[];
  iterations: number;
  transient: number;
}): DiscreteMapResult {
  const dim = cfg.varNames.length;
  const rhs = compileSystem(cfg.equations, cfg.varNames, cfg.paramNames, 'n');
  const params = Float64Array.from(cfg.paramValues);
  const total = Math.max(1, Math.min(20000, cfg.iterations + cfg.transient));
  const keep = Math.max(1, total - cfg.transient);
  const states = new Float64Array(keep * dim);
  const cur = Float64Array.from(cfg.initial);
  const next = new Float64Array(dim);
  let diverged = false;
  let kept = 0;

  const cobwebPts: number[] = [];
  if (dim === 1) cobwebPts.push(cur[0], 0);

  for (let n = 0; n < total; n++) {
    if (!evalRhs(rhs, cur, n, params, next)) {
      diverged = true;
      break;
    }
    if (dim === 1 && n >= cfg.transient && cobwebPts.length < 2000) {
      cobwebPts.push(cur[0], next[0], next[0], next[0]);
    }
    cur.set(next);
    if (n >= cfg.transient && kept < keep) {
      states.set(cur, kept * dim);
      kept++;
    }
  }

  // Sample 1D map curve f(x) over [min, max]
  let curveX = new Float64Array(0);
  let curveY = new Float64Array(0);
  if (dim === 1) {
    let minX = 0;
    let maxX = 1;
    for (let i = 0; i < kept; i++) {
      if (states[i] < minX) minX = states[i];
      if (states[i] > maxX) maxX = states[i];
    }
    const pad = Math.max(0.1, (maxX - minX) * 0.15);
    minX -= pad;
    maxX += pad;
    const samples = 240;
    curveX = new Float64Array(samples);
    curveY = new Float64Array(samples);
    const probe = new Float64Array(1);
    for (let i = 0; i < samples; i++) {
      const xv = minX + ((maxX - minX) * i) / (samples - 1);
      probe[0] = xv;
      curveX[i] = xv;
      const yv = rhs[0](probe, 0, params);
      curveY[i] = Number.isFinite(yv) ? yv : NaN;
    }
  }

  // Periodic orbit & fixed-point detection on tail of trajectory
  let fixedPoint: number | null = null;
  let period: number | null = null;
  if (!diverged && kept >= 20) {
    const tail = kept - 1;
    for (let p = 1; p <= Math.min(16, Math.floor(kept / 2)); p++) {
      let match = true;
      for (let d = 0; d < dim; d++) {
        if (Math.abs(states[tail * dim + d] - states[(tail - p) * dim + d]) > 1e-4) {
          match = false;
          break;
        }
      }
      if (match) {
        period = p;
        if (p === 1 && dim === 1) fixedPoint = states[tail];
        break;
      }
    }
  }

  return {
    states: states.subarray(0, kept * dim),
    count: kept,
    dim,
    cobweb: Float64Array.from(cobwebPts),
    curveX,
    curveY,
    fixedPoint,
    period,
    diverged,
  };
}

export function computeBifurcation(cfg: {
  kind: 'ode' | 'map';
  equations: string[];
  varNames: string[];
  paramNames: string[];
  paramValues: number[];
  initial: number[];
  sweepParamIndex: number;
  pMin: number;
  pMax: number;
  resolution: number;
  targetVarIndex: number;
  iterations: number;
  transient: number;
}): { points: Float32Array; count: number } {
  const rhs = compileSystem(cfg.equations, cfg.varNames, cfg.paramNames, cfg.kind === 'map' ? 'n' : 't');
  const dim = cfg.varNames.length;
  const params = Float64Array.from(cfg.paramValues);
  const res = Math.max(20, Math.min(1200, cfg.resolution));
  const out: number[] = [];

  if (cfg.kind === 'map') {
    const total = Math.min(1500, cfg.iterations + cfg.transient);
    const cur = new Float64Array(dim);
    const next = new Float64Array(dim);
    for (let s = 0; s < res; s++) {
      const pVal = cfg.pMin + ((cfg.pMax - cfg.pMin) * s) / (res - 1);
      params[cfg.sweepParamIndex] = pVal;
      cur.set(cfg.initial);
      for (let n = 0; n < total; n++) {
        if (!evalRhs(rhs, cur, n, params, next)) break;
        cur.set(next);
        if (n >= cfg.transient) {
          out.push(pVal, cur[cfg.targetVarIndex]);
        }
      }
    }
  } else {
    // Continuous ODE bifurcation: collect local maxima of targetVarIndex after transient
    const steps = 1600;
    const transientSteps = 900;
    const h = 0.02;
    const y = new Float64Array(dim);
    const k1 = new Float64Array(dim);
    const k2 = new Float64Array(dim);
    const k3 = new Float64Array(dim);
    const k4 = new Float64Array(dim);
    const tmp = new Float64Array(dim);

    for (let s = 0; s < Math.min(res, 220); s++) {
      const pVal = cfg.pMin + ((cfg.pMax - cfg.pMin) * s) / (Math.min(res, 220) - 1);
      params[cfg.sweepParamIndex] = pVal;
      y.set(cfg.initial);
      let prev2 = y[cfg.targetVarIndex];
      let prev1 = prev2;
      for (let step = 0; step < steps; step++) {
        const t = step * h;
        if (!evalRhs(rhs, y, t, params, k1)) break;
        for (let i = 0; i < dim; i++) tmp[i] = y[i] + 0.5 * h * k1[i];
        if (!evalRhs(rhs, tmp, t + 0.5 * h, params, k2)) break;
        for (let i = 0; i < dim; i++) tmp[i] = y[i] + 0.5 * h * k2[i];
        if (!evalRhs(rhs, tmp, t + 0.5 * h, params, k3)) break;
        for (let i = 0; i < dim; i++) tmp[i] = y[i] + h * k3[i];
        if (!evalRhs(rhs, tmp, t + h, params, k4)) break;
        for (let i = 0; i < dim; i++) y[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
        const curV = y[cfg.targetVarIndex];
        if (step > transientSteps && prev1 > prev2 && prev1 > curV) {
          out.push(pVal, prev1);
        }
        prev2 = prev1;
        prev1 = curV;
      }
    }
  }

  return { points: Float32Array.from(out), count: out.length / 2 };
}

export function estimateLyapunov(cfg: {
  equations: string[];
  varNames: string[];
  paramNames: string[];
  paramValues: number[];
  initial: number[];
  t0: number;
  tEnd: number;
  dt: number;
  perturbation: number;
  renormSteps: number;
  transientTime: number;
}): { times: Float64Array; lambdas: Float64Array; largest: number; interpretation: string } {
  const dim = cfg.varNames.length;
  const rhs = compileSystem(cfg.equations, cfg.varNames, cfg.paramNames, 't');
  const params = Float64Array.from(cfg.paramValues);
  const h = Math.max(0.002, Math.min(0.05, cfg.dt || 0.01));
  const d0 = Math.max(1e-9, cfg.perturbation || 1e-6);
  const renorm = Math.max(2, cfg.renormSteps || 10);

  const yA = Float64Array.from(cfg.initial);
  const yB = Float64Array.from(cfg.initial);
  yB[0] += d0;

  const k1 = new Float64Array(dim);
  const k2 = new Float64Array(dim);
  const k3 = new Float64Array(dim);
  const k4 = new Float64Array(dim);
  const tmp = new Float64Array(dim);

  const stepRk4 = (y: Float64Array, t: number): boolean => {
    if (!evalRhs(rhs, y, t, params, k1)) return false;
    for (let i = 0; i < dim; i++) tmp[i] = y[i] + 0.5 * h * k1[i];
    if (!evalRhs(rhs, tmp, t + 0.5 * h, params, k2)) return false;
    for (let i = 0; i < dim; i++) tmp[i] = y[i] + 0.5 * h * k2[i];
    if (!evalRhs(rhs, tmp, t + 0.5 * h, params, k3)) return false;
    for (let i = 0; i < dim; i++) tmp[i] = y[i] + h * k3[i];
    if (!evalRhs(rhs, tmp, t + h, params, k4)) return false;
    for (let i = 0; i < dim; i++) y[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    return true;
  };

  let t = cfg.t0;
  const tTrans = cfg.t0 + Math.max(0, cfg.transientTime);
  while (t < tTrans) {
    if (!stepRk4(yA, t)) break;
    t += h;
  }
  yB.set(yA);
  yB[0] += d0;

  const totalSteps = Math.min(40000, Math.max(50, Math.floor((cfg.tEnd - t) / h)));
  let sumLog = 0;
  let elapsed = 0;
  const outT: number[] = [];
  const outL: number[] = [];

  for (let s = 1; s <= totalSteps; s++) {
    if (!stepRk4(yA, t) || !stepRk4(yB, t)) break;
    t += h;
    elapsed += h;
    if (s % renorm === 0) {
      let distSq = 0;
      for (let i = 0; i < dim; i++) {
        const d = yB[i] - yA[i];
        distSq += d * d;
      }
      const dist = Math.sqrt(distSq);
      if (dist > 0 && Number.isFinite(dist)) {
        sumLog += Math.log(dist / d0);
        const scale = d0 / dist;
        for (let i = 0; i < dim; i++) yB[i] = yA[i] + (yB[i] - yA[i]) * scale;
        outT.push(t);
        outL.push(sumLog / elapsed);
      }
    }
  }

  const largest = outL.length ? outL[outL.length - 1] : 0;
  const interpretation =
    largest > 0.01
      ? 'Positive (nearby trajectories diverge exponentially — finite-time indicator of chaos)'
      : largest < -0.01
        ? 'Negative (nearby trajectories contract toward an attractor)'
        : 'Near zero (neutral / periodic or quasiperiodic behavior)';

  return {
    times: Float64Array.from(outT),
    lambdas: Float64Array.from(outL),
    largest,
    interpretation,
  };
}

export function computePoincare(cfg: {
  states: Float64Array;
  dim: number;
  count: number;
  sectionVar: number;
  sectionValue: number;
  direction: 'positive' | 'negative' | 'both';
  transientFraction: number;
  uVar: number;
  vVar: number;
}): { crossings: Float64Array; returnMap: Float32Array; crossingCount: number } {
  const start = Math.floor(cfg.count * Math.max(0, Math.min(0.8, cfg.transientFraction)));
  const crossings: number[] = [];
  const uVals: number[] = [];

  for (let i = start + 1; i < cfg.count; i++) {
    const prev = cfg.states[(i - 1) * cfg.dim + cfg.sectionVar] - cfg.sectionValue;
    const curr = cfg.states[i * cfg.dim + cfg.sectionVar] - cfg.sectionValue;
    const posCross = prev <= 0 && curr > 0;
    const negCross = prev >= 0 && curr < 0;
    if (
      (cfg.direction === 'positive' && !posCross) ||
      (cfg.direction === 'negative' && !negCross) ||
      (cfg.direction === 'both' && !posCross && !negCross)
    ) {
      continue;
    }
    const alpha = Math.abs(curr - prev) > 1e-12 ? -prev / (curr - prev) : 0.5;
    for (let d = 0; d < cfg.dim; d++) {
      const a = cfg.states[(i - 1) * cfg.dim + d];
      const b = cfg.states[i * cfg.dim + d];
      crossings.push(a + alpha * (b - a));
    }
    const uA = cfg.states[(i - 1) * cfg.dim + cfg.uVar];
    const uB = cfg.states[i * cfg.dim + cfg.uVar];
    uVals.push(uA + alpha * (uB - uA));
  }

  const returnPts: number[] = [];
  for (let i = 0; i + 1 < uVals.length; i++) {
    returnPts.push(uVals[i], uVals[i + 1]);
  }

  return {
    crossings: Float64Array.from(crossings),
    returnMap: Float32Array.from(returnPts),
    crossingCount: uVals.length,
  };
}

export interface EquilibriumInfo {
  point: number[];
  eigenvalues: Array<{ re: number; im: number }>;
  classification: string;
}

export function analyzeEquilibria(cfg: {
  equations: string[];
  varNames: string[];
  paramNames: string[];
  paramValues: number[];
  initial: number[];
}): EquilibriumInfo[] {
  const dim = cfg.varNames.length;
  if (dim > 6) return []; // keep interactive N-D equilibrium search fast
  const rhs = compileSystem(cfg.equations, cfg.varNames, cfg.paramNames, 't');
  const params = Float64Array.from(cfg.paramValues);
  const f = new Float64Array(dim);
  const fPert = new Float64Array(dim);
  const jac = new Float64Array(dim * dim);

  const seeds: number[][] = [
    new Array(dim).fill(0),
    [...cfg.initial],
    cfg.initial.map((v) => -v),
    cfg.initial.map((v, i) => v + (i % 2 === 0 ? 1 : -1)),
  ];

  const found: number[][] = [];
  const x = new Float64Array(dim);

  for (const seed of seeds) {
    x.set(seed);
    let converged = false;
    for (let iter = 0; iter < 35; iter++) {
      if (!evalRhs(rhs, x, 0, params, f)) break;
      if (vecNorm(f) < 1e-8) {
        converged = true;
        break;
      }
      for (let j = 0; j < dim; j++) {
        const orig = x[j];
        const eps = 1e-6 * Math.max(1, Math.abs(orig));
        x[j] = orig + eps;
        evalRhs(rhs, x, 0, params, fPert);
        x[j] = orig;
        for (let i = 0; i < dim; i++) jac[i * dim + j] = (fPert[i] - f[i]) / eps;
      }
      const delta = solveLinearSystem(jac, f, dim);
      if (!delta) break;
      for (let i = 0; i < dim; i++) x[i] -= 0.8 * delta[i];
      if (x.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e5)) break;
    }
    if (converged && !found.some((p) => p.every((v, i) => Math.abs(v - x[i]) < 1e-3))) {
      found.push(Array.from(x));
    }
  }

  return found.map((pt) => {
    x.set(pt);
    evalRhs(rhs, x, 0, params, f);
    for (let j = 0; j < dim; j++) {
      const orig = x[j];
      const eps = 1e-6 * Math.max(1, Math.abs(orig));
      x[j] = orig + eps;
      evalRhs(rhs, x, 0, params, fPert);
      x[j] = orig;
      for (let i = 0; i < dim; i++) jac[i * dim + j] = (fPert[i] - f[i]) / eps;
    }
    const eigenvalues = computeRealMatrixEigenvalues(jac, dim);
    const maxRe = Math.max(...eigenvalues.map((e) => e.re));
    const minRe = Math.min(...eigenvalues.map((e) => e.re));
    const hasComplex = eigenvalues.some((e) => Math.abs(e.im) > 1e-5);
    const hasZero = eigenvalues.some((e) => Math.abs(e.re) < 1e-5);
    let classification = 'Inconclusive (zero / neutral eigenvalue)';
    if (!hasZero) {
      if (maxRe < -1e-5) classification = hasComplex ? 'Stable Spiral' : 'Stable Node';
      else if (minRe > 1e-5) classification = hasComplex ? 'Unstable Spiral' : 'Unstable Node';
      else classification = 'Saddle Point';
    } else if (hasComplex && Math.abs(maxRe) < 1e-5 && Math.abs(minRe) < 1e-5) {
      classification = 'Center (linearly neutral — nonlinear terms may alter stability)';
    }
    return { point: pt, eigenvalues, classification };
  });
}

// General N x N real Hessenberg + QR iteration for eigenvalues
function computeRealMatrixEigenvalues(mat: Float64Array, n: number): Array<{ re: number; im: number }> {
  const H = new Float64Array(mat);
  // Reduce to upper Hessenberg via Householder-free elementary similarity
  for (let k = 0; k < n - 2; k++) {
    let pivot = k + 1;
    let maxV = Math.abs(H[pivot * n + k]);
    for (let i = k + 2; i < n; i++) {
      if (Math.abs(H[i * n + k]) > maxV) {
        maxV = Math.abs(H[i * n + k]);
        pivot = i;
      }
    }
    if (maxV < 1e-12) continue;
    if (pivot !== k + 1) {
      for (let j = k; j < n; j++) {
        const t = H[(k + 1) * n + j];
        H[(k + 1) * n + j] = H[pivot * n + j];
        H[pivot * n + j] = t;
      }
      for (let i = 0; i < n; i++) {
        const t = H[i * n + (k + 1)];
        H[i * n + (k + 1)] = H[i * n + pivot];
        H[i * n + pivot] = t;
      }
    }
    for (let i = k + 2; i < n; i++) {
      const m = H[i * n + k] / H[(k + 1) * n + k];
      if (m === 0) continue;
      for (let j = k; j < n; j++) H[i * n + j] -= m * H[(k + 1) * n + j];
      for (let r = 0; r < n; r++) H[r * n + (k + 1)] += m * H[r * n + i];
    }
  }

  // Shifted QR via Givens rotations
  const cs = new Float64Array(n);
  const sn = new Float64Array(n);
  for (let iter = 0; iter < 80 * n; iter++) {
    const shift = H[(n - 1) * n + (n - 1)];
    for (let i = 0; i < n; i++) H[i * n + i] -= shift;
    for (let i = 0; i < n - 1; i++) {
      const a = H[i * n + i];
      const b = H[(i + 1) * n + i];
      const r = Math.hypot(a, b);
      if (r < 1e-15) {
        cs[i] = 1;
        sn[i] = 0;
        continue;
      }
      cs[i] = a / r;
      sn[i] = b / r;
      for (let j = i; j < n; j++) {
        const x = H[i * n + j];
        const y = H[(i + 1) * n + j];
        H[i * n + j] = cs[i] * x + sn[i] * y;
        H[(i + 1) * n + j] = -sn[i] * x + cs[i] * y;
      }
    }
    for (let i = 0; i < n - 1; i++) {
      for (let r = 0; r <= Math.min(n - 1, i + 1); r++) {
        const x = H[r * n + i];
        const y = H[r * n + (i + 1)];
        H[r * n + i] = cs[i] * x + sn[i] * y;
        H[r * n + (i + 1)] = -sn[i] * x + cs[i] * y;
      }
    }
    for (let i = 0; i < n; i++) H[i * n + i] += shift;
  }

  // Extract 1x1 real and 2x2 conjugate blocks
  const eigs: Array<{ re: number; im: number }> = [];
  let i = 0;
  while (i < n) {
    if (i < n - 1 && Math.abs(H[(i + 1) * n + i]) > 1e-5) {
      const a = H[i * n + i];
      const b = H[i * n + (i + 1)];
      const c = H[(i + 1) * n + i];
      const d = H[(i + 1) * n + (i + 1)];
      const tr = (a + d) / 2;
      const disc = (a - d) * (a - d) / 4 + b * c;
      if (disc < 0) {
        const im = Math.sqrt(-disc);
        eigs.push({ re: tr, im }, { re: tr, im: -im });
      } else {
        const sq = Math.sqrt(disc);
        eigs.push({ re: tr + sq, im: 0 }, { re: tr - sq, im: 0 });
      }
      i += 2;
    } else {
      eigs.push({ re: H[i * n + i], im: 0 });
      i += 1;
    }
  }
  return eigs;
}

export interface VectorFieldResult {
  origins: Float32Array;
  vectors: Float32Array;
  count: number;
  maxMag: number;
}

export function computeVectorField(cfg: {
  equations: string[];
  varNames: string[];
  paramNames: string[];
  paramValues: number[];
  baseState: number[];
  projection: [number, number, number];
  bounds: { cx: number; cy: number; cz: number; radius: number };
  is3D: boolean;
}): VectorFieldResult {
  const rhs = compileSystem(cfg.equations, cfg.varNames, cfg.paramNames, 't');
  const params = Float64Array.from(cfg.paramValues);
  const dim = cfg.varNames.length;
  const state = Float64Array.from(cfg.baseState);
  const dy = new Float64Array(dim);
  const [ix, iy, iz] = cfg.projection;
  const { cx, cy, cz, radius } = cfg.bounds;
  const n = cfg.is3D ? 5 : 11;
  const origins: number[] = [];
  const vectors: number[] = [];
  let maxMag = 1e-6;

  const evalAt = (x: number, y: number, z: number) => {
    state.set(cfg.baseState);
    if (ix >= 0 && ix < dim) state[ix] = x;
    if (iy >= 0 && iy < dim) state[iy] = y;
    if (cfg.is3D && iz >= 0 && iz < dim) state[iz] = z;
    if (!evalRhs(rhs, state, 0, params, dy)) return;
    const vx = ix >= 0 && ix < dim ? dy[ix] : 0;
    const vy = iy >= 0 && iy < dim ? dy[iy] : 0;
    const vz = cfg.is3D && iz >= 0 && iz < dim ? dy[iz] : 0;
    const mag = Math.hypot(vx, vy, vz);
    if (mag > maxMag) maxMag = mag;
    origins.push(x, y, z);
    vectors.push(vx, vy, vz);
  };

  const kMax = cfg.is3D ? n : 1;
  for (let i = 0; i < n; i++) {
    const x = cx - radius + (2 * radius * i) / Math.max(1, n - 1);
    for (let j = 0; j < n; j++) {
      const y = cy - radius + (2 * radius * j) / Math.max(1, n - 1);
      for (let k = 0; k < kMax; k++) {
        const z = cfg.is3D ? cz - radius + (2 * radius * k) / Math.max(1, n - 1) : 0;
        evalAt(x, y, z);
      }
    }
  }

  return {
    origins: Float32Array.from(origins),
    vectors: Float32Array.from(vectors),
    count: origins.length / 3,
    maxMag,
  };
}

export function computeSaddleManifolds(cfg: {
  equations: string[];
  varNames: string[];
  paramNames: string[];
  paramValues: number[];
  initial: number[];
  dt: number;
}): Array<{ kind: 'stable' | 'unstable'; states: Float64Array; dim: number; count: number }> {
  const dim = cfg.varNames.length;
  if (dim > 4) return [];
  const eqs = analyzeEquilibria(cfg).filter((e) => e.classification === 'Saddle Point');
  if (!eqs.length) return [];

  const rhs = compileSystem(cfg.equations, cfg.varNames, cfg.paramNames, 't');
  const params = Float64Array.from(cfg.paramValues);
  const f = new Float64Array(dim);
  const fPert = new Float64Array(dim);
  const jac = new Float64Array(dim * dim);
  const out: Array<{ kind: 'stable' | 'unstable'; states: Float64Array; dim: number; count: number }> = [];

  // Power iteration on (J - shift*I)^(-1) to approximate eigenvector nearest target eigenvalue
  const approxEigenvector = (targetRe: number): number[] => {
    const M = new Float64Array(jac);
    for (let i = 0; i < dim; i++) M[i * dim + i] -= targetRe + 1e-4;
    const v = new Float64Array(dim).map((_, i) => (i === 0 ? 1 : 0.37 * (i + 1)));
    for (let it = 0; it < 12; it++) {
      const next = solveLinearSystem(M, v, dim);
      if (!next) break;
      const nrm = vecNorm(next) || 1;
      for (let i = 0; i < dim; i++) next[i] /= nrm;
      v.set(next);
    }
    return Array.from(v);
  };

  for (const eq of eqs.slice(0, 2)) {
    const pt = eq.point;
    const x = Float64Array.from(pt);
    evalRhs(rhs, x, 0, params, f);
    for (let j = 0; j < dim; j++) {
      const orig = x[j];
      const eps = 1e-6 * Math.max(1, Math.abs(orig));
      x[j] = orig + eps;
      evalRhs(rhs, x, 0, params, fPert);
      x[j] = orig;
      for (let i = 0; i < dim; i++) jac[i * dim + j] = (fPert[i] - f[i]) / eps;
    }
    const realEigs = eq.eigenvalues.filter((e) => Math.abs(e.im) < 1e-4);
    const unstableEig = realEigs.find((e) => e.re > 1e-4);
    const stableEig = realEigs.find((e) => e.re < -1e-4);

    const branches: Array<{ kind: 'stable' | 'unstable'; vec: number[]; dir: 1 | -1 }> = [];
    if (unstableEig) branches.push({ kind: 'unstable', vec: approxEigenvector(unstableEig.re), dir: 1 });
    if (stableEig) branches.push({ kind: 'stable', vec: approxEigenvector(stableEig.re), dir: -1 });
    if (!branches.length) {
      branches.push(
        { kind: 'unstable', vec: pt.map((_, i) => (i === 0 ? 1 : 0)), dir: 1 },
        { kind: 'stable', vec: pt.map((_, i) => (i === 1 ? 1 : 0)), dir: -1 },
      );
    }

    for (const br of branches) {
      for (const sign of [1, -1] as const) {
        const seed = pt.map((v, i) => v + sign * 0.04 * br.vec[i]);
        const res = solveOdeSystem({
          equations: br.dir === 1 ? cfg.equations : cfg.equations.map((s) => `-(${s})`),
          varNames: cfg.varNames,
          paramNames: cfg.paramNames,
          paramValues: cfg.paramValues,
          initial: seed,
          solver: 'RK4',
          t0: 0,
          tEnd: 8,
          dt: Math.max(0.01, cfg.dt),
          tol: 1e-6,
        });
        if (res.count > 2 && !res.diverged) {
          out.push({ kind: br.kind, states: res.states, dim: res.dim, count: res.count });
        }
      }
    }
  }
  return out;
}

export function computeLyapunovSpectrum(cfg: {
  equations: string[];
  varNames: string[];
  paramNames: string[];
  paramValues: number[];
  initial: number[];
  t0: number;
  tEnd: number;
  dt: number;
}): { spectrum: number[]; kaplanYorkeDim: number } {
  const dim = cfg.varNames.length;
  const rhs = compileSystem(cfg.equations, cfg.varNames, cfg.paramNames, 't');
  const params = Float64Array.from(cfg.paramValues);
  const h = Math.max(0.005, Math.min(0.03, cfg.dt || 0.01));
  const y = Float64Array.from(cfg.initial);
  const f = new Float64Array(dim);
  const fPert = new Float64Array(dim);
  const jac = new Float64Array(dim * dim);

  // Tangent basis Q (dim x dim) initialized to identity
  const Q = Array.from({ length: dim }, (_, i) => {
    const v = new Float64Array(dim);
    v[i] = 1;
    return v;
  });
  const sums = new Float64Array(dim);
  const steps = Math.min(6000, Math.max(100, Math.floor((cfg.tEnd - cfg.t0) / h)));
  let elapsed = 0;

  for (let s = 0; s < steps; s++) {
    const t = cfg.t0 + s * h;
    if (!evalRhs(rhs, y, t, params, f)) break;
    // Numerical Jacobian at y
    for (let j = 0; j < dim; j++) {
      const orig = y[j];
      const eps = 1e-5 * Math.max(1, Math.abs(orig));
      y[j] = orig + eps;
      evalRhs(rhs, y, t, params, fPert);
      y[j] = orig;
      for (let i = 0; i < dim; i++) jac[i * dim + j] = (fPert[i] - f[i]) / eps;
    }
    // Advance state + tangent vectors via Euler/Heun
    for (let i = 0; i < dim; i++) y[i] += h * f[i];
    for (let col = 0; col < dim; col++) {
      const q = Q[col];
      const dq = new Float64Array(dim);
      for (let i = 0; i < dim; i++) {
        let sum = 0;
        for (let j = 0; j < dim; j++) sum += jac[i * dim + j] * q[j];
        dq[i] = sum;
      }
      for (let i = 0; i < dim; i++) q[i] += h * dq[i];
    }
    elapsed += h;

    // Modified Gram-Schmidt QR orthonormalization every 5 steps
    if ((s + 1) % 5 === 0) {
      for (let i = 0; i < dim; i++) {
        for (let j = 0; j < i; j++) {
          let dot = 0;
          for (let k = 0; k < dim; k++) dot += Q[i][k] * Q[j][k];
          for (let k = 0; k < dim; k++) Q[i][k] -= dot * Q[j][k];
        }
        const nrm = vecNorm(Q[i]);
        if (nrm > 1e-12) {
          sums[i] += Math.log(nrm);
          for (let k = 0; k < dim; k++) Q[i][k] /= nrm;
        }
      }
    }
  }

  const spectrum = Array.from(sums, (v) => (elapsed > 0 ? v / elapsed : 0)).sort((a, b) => b - a);
  // Kaplan-Yorke dimension
  let running = 0;
  let j = 0;
  for (let i = 0; i < spectrum.length; i++) {
    if (running + spectrum[i] >= 0) {
      running += spectrum[i];
      j = i + 1;
    } else break;
  }
  const kaplanYorkeDim = j < spectrum.length && Math.abs(spectrum[j]) > 1e-9 ? j + running / Math.abs(spectrum[j]) : j;
  return { spectrum, kaplanYorkeDim };
}

export function computeBasinOfAttraction(cfg: {
  equations: string[];
  varNames: string[];
  paramNames: string[];
  paramValues: number[];
  baseState: number[];
  projection: [number, number, number];
  bounds: { cx: number; cy: number; radius: number };
}): { grid: Int16Array; size: number; attractorCount: number } {
  const size = 44;
  const grid = new Int16Array(size * size);
  const rhs = compileSystem(cfg.equations, cfg.varNames, cfg.paramNames, 't');
  const params = Float64Array.from(cfg.paramValues);
  const dim = cfg.varNames.length;
  const [ix, iy] = cfg.projection;
  const { cx, cy, radius } = cfg.bounds;
  const attractors: number[][] = [];
  const y = new Float64Array(dim);
  const k1 = new Float64Array(dim);
  const k2 = new Float64Array(dim);
  const tmp = new Float64Array(dim);
  const h = 0.04;

  for (let row = 0; row < size; row++) {
    const y0 = cy + radius - (2 * radius * row) / (size - 1);
    for (let col = 0; col < size; col++) {
      const x0 = cx - radius + (2 * radius * col) / (size - 1);
      y.set(cfg.baseState);
      if (ix >= 0 && ix < dim) y[ix] = x0;
      if (iy >= 0 && iy < dim) y[iy] = y0;

      let ok = true;
      for (let s = 0; s < 140; s++) {
        if (!evalRhs(rhs, y, s * h, params, k1)) { ok = false; break; }
        for (let i = 0; i < dim; i++) tmp[i] = y[i] + 0.5 * h * k1[i];
        if (!evalRhs(rhs, tmp, (s + 0.5) * h, params, k2)) { ok = false; break; }
        for (let i = 0; i < dim; i++) y[i] += h * k2[i];
        if (y.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e4)) { ok = false; break; }
      }

      if (!ok) {
        grid[row * size + col] = -1;
        continue;
      }
      const endPt = [y[ix] ?? 0, y[iy] ?? 0];
      let foundIdx = attractors.findIndex((a) => Math.hypot(a[0] - endPt[0], a[1] - endPt[1]) < radius * 0.25);
      if (foundIdx < 0 && attractors.length < 12) {
        attractors.push(endPt);
        foundIdx = attractors.length - 1;
      }
      grid[row * size + col] = foundIdx;
    }
  }
  return { grid, size, attractorCount: attractors.length };
}

export function estimateDimensionsAndSpectrum(cfg: {
  states: Float64Array;
  times: Float64Array;
  dim: number;
  count: number;
  varIdx: number;
}): { boxDim: number; corrDim: number; freqs: Float32Array; mags: Float32Array } {
  const { states, times, dim, count, varIdx } = cfg;
  // 1. Box-counting dimension on 2D/3D projected points
  const start = Math.floor(count * 0.2);
  let minV = Infinity, maxV = -Infinity;
  for (let i = start; i < count; i += 2) {
    const x = states[i * dim];
    if (x < minV) minV = x;
    if (x > maxV) maxV = x;
  }
  const span = Math.max(1e-4, maxV - minV);
  const scales = [8, 16, 32, 64];
  const logInvEps: number[] = [];
  const logN: number[] = [];
  for (const g of scales) {
    const boxes = new Set<string>();
    for (let i = start; i < count; i += 2) {
      const bx = Math.floor(((states[i * dim] - minV) / span) * g);
      const by = dim > 1 ? Math.floor(((states[i * dim + 1] - minV) / span) * g) : 0;
      const bz = dim > 2 ? Math.floor(((states[i * dim + 2] - minV) / span) * g) : 0;
      boxes.add(`${bx},${by},${bz}`);
    }
    logInvEps.push(Math.log(g));
    logN.push(Math.log(Math.max(1, boxes.size)));
  }
  const boxDim = linearSlope(logInvEps, logN);

  // 2. Correlation dimension D2
  const sampleCount = Math.min(220, count - start);
  const stride = Math.max(1, Math.floor((count - start) / Math.max(1, sampleCount)));
  const pts: number[][] = [];
  for (let i = start; i < count && pts.length < 220; i += stride) {
    pts.push([states[i * dim], dim > 1 ? states[i * dim + 1] : 0, dim > 2 ? states[i * dim + 2] : 0]);
  }
  const radii = [0.05, 0.1, 0.2, 0.4].map((f) => f * span);
  const logR: number[] = [];
  const logC: number[] = [];
  const totalPairs = Math.max(1, (pts.length * (pts.length - 1)) / 2);
  for (const r of radii) {
    let hits = 0;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]);
        if (d < r) hits++;
      }
    }
    if (hits > 0) {
      logR.push(Math.log(r));
      logC.push(Math.log(hits / totalPairs));
    }
  }
  const corrDim = logR.length >= 2 ? linearSlope(logR, logC) : boxDim;

  // 3. Power spectrum via DFT on uniformly sampled varIdx
  const N = Math.min(256, count);
  const step = Math.max(1, Math.floor(count / N));
  const sig = new Float64Array(N);
  let mean = 0;
  for (let i = 0; i < N; i++) {
    const val = states[Math.min(count - 1, i * step) * dim + varIdx];
    sig[i] = val;
    mean += val;
  }
  mean /= N;
  for (let i = 0; i < N; i++) sig[i] -= mean;

  const dtTotal = Math.max(1e-4, (times[Math.min(count - 1, (N - 1) * step)] ?? N) - (times[0] ?? 0));
  const half = Math.floor(N / 2);
  const freqs = new Float32Array(half);
  const mags = new Float32Array(half);
  for (let k = 1; k < half; k++) {
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) {
      const ang = (2 * Math.PI * k * n) / N;
      re += sig[n] * Math.cos(ang);
      im -= sig[n] * Math.sin(ang);
    }
    freqs[k] = k / dtTotal;
    mags[k] = Math.hypot(re, im) / N;
  }

  return { boxDim: Math.max(0, boxDim), corrDim: Math.max(0, corrDim), freqs, mags };
}

function linearSlope(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) * (xs[i] - mx);
  }
  return den > 1e-12 ? num / den : 0;
}

export function computeRecurrencePlot(cfg: {
  states: Float64Array;
  dim: number;
  count: number;
}): { matrix: Uint8Array; size: number; recurrenceRate: number } {
  const size = Math.min(120, Math.max(16, cfg.count));
  const stride = Math.max(1, Math.floor(cfg.count / size));
  const pts: number[][] = [];
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < size; i++) {
    const idx = Math.min(cfg.count - 1, i * stride);
    const vec: number[] = [];
    for (let d = 0; d < Math.min(3, cfg.dim); d++) {
      const val = cfg.states[idx * cfg.dim + d];
      vec.push(val);
      if (val < minV) minV = val;
      if (val > maxV) maxV = val;
    }
    pts.push(vec);
  }
  const eps = Math.max(1e-4, (maxV - minV) * 0.14);
  const matrix = new Uint8Array(size * size);
  let hits = 0;
  for (let i = 0; i < size; i++) {
    for (let j = i; j < size; j++) {
      let d2 = 0;
      for (let d = 0; d < pts[i].length; d++) {
        const diff = pts[i][d] - pts[j][d];
        d2 += diff * diff;
      }
      if (Math.sqrt(d2) <= eps) {
        matrix[i * size + j] = 1;
        matrix[j * size + i] = 1;
        hits += i === j ? 1 : 2;
      }
    }
  }
  return { matrix, size, recurrenceRate: hits / (size * size) };
}
