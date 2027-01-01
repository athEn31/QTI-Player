import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DYNAMICAL_PRESETS,
  type DynamicalPreset,
  type DynParam,
  type OdeSolverId,
  type SystemKind,
} from '../utils/dynamicsPresets';
import type { DiscreteMapResult, EquilibriumInfo, OdeRunResult, VectorFieldResult } from '../utils/dynamicsSolvers';
import type { DynamicsSubView } from '../components/DynamicsViewport';

export function useDynamicalSystems(active: boolean) {
  const initialPreset = DYNAMICAL_PRESETS[0]; // Lorenz
  const [presetId, setPresetId] = useState(initialPreset.id);
  const [kind, setKind] = useState<SystemKind>(initialPreset.kind);
  const [varNames, setVarNames] = useState<string[]>(initialPreset.varNames);
  const [equations, setEquations] = useState<string[]>(initialPreset.equations);
  const [initial, setInitial] = useState<number[]>(initialPreset.initial);
  const [extraInitials, setExtraInitials] = useState<number[][]>([]);
  const [perturbation, setPerturbation] = useState(0);
  const [params, setParams] = useState<DynParam[]>(initialPreset.params);
  const [solver, setSolver] = useState<OdeSolverId>(initialPreset.solver);
  const [t0, setT0] = useState(initialPreset.t0);
  const [tEnd, setTEnd] = useState(initialPreset.tEnd);
  const [dt, setDt] = useState(initialPreset.dt);
  const [tol, setTol] = useState(initialPreset.tol);
  const [iterations, setIterations] = useState(initialPreset.iterations);
  const [transient, setTransient] = useState(initialPreset.transient);
  const [projection, setProjection] = useState<[number, number, number]>(initialPreset.projection);

  const [subView, setSubView] = useState<DynamicsSubView>('phase');
  const [sweepParamIdx, setSweepParamIdx] = useState(0);
  const [pMin, setPMin] = useState(initialPreset.params[0]?.min ?? 0);
  const [pMax, setPMax] = useState(initialPreset.params[0]?.max ?? 4);
  const [poincareVar, setPoincareVar] = useState(initialPreset.poincareVar ?? 2);
  const [poincareVal, setPoincareVal] = useState(initialPreset.poincareValue ?? 25);
  const [poincareDir, setPoincareDir] = useState<'positive' | 'negative' | 'both'>('positive');

  const [computing, setComputing] = useState(false);
  const [error, setError] = useState('');
  const [odeMain, setOdeMain] = useState<OdeRunResult | null>(null);
  const [odeExtras, setOdeExtras] = useState<OdeRunResult[]>([]);
  const [odePerturbed, setOdePerturbed] = useState<OdeRunResult | null>(null);
  const [divergence, setDivergence] = useState<Float64Array | null>(null);
  const [mapResult, setMapResult] = useState<DiscreteMapResult | null>(null);
  const [bifurcation, setBifurcation] = useState<{ points: Float32Array; count: number; paramName: string; varName: string } | null>(null);
  const [lyapunov, setLyapunov] = useState<{
    times: Float64Array;
    lambdas: Float64Array;
    largest: number;
    interpretation: string;
    spectrum?: number[];
    kaplanYorkeDim?: number;
  } | null>(null);
  const [poincare, setPoincare] = useState<{ crossings: Float64Array; returnMap: Float32Array; crossingCount: number } | null>(null);
  const [equilibria, setEquilibria] = useState<EquilibriumInfo[]>([]);
  const [showVectorField, setShowVectorField] = useState(false);
  const [vectorField, setVectorField] = useState<VectorFieldResult | null>(null);
  const [manifolds, setManifolds] = useState<Array<{ kind: 'stable' | 'unstable'; states: Float64Array; dim: number; count: number }>>([]);
  const [basin, setBasin] = useState<{ grid: Int16Array; size: number; attractorCount: number } | null>(null);
  const [dimensions, setDimensions] = useState<{ boxDim: number; corrDim: number; freqs: Float32Array; mags: Float32Array } | null>(null);
  const [recurrence, setRecurrence] = useState<{ matrix: Uint8Array; size: number; recurrenceRate: number } | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);

  const spawnWorker = useCallback((onMessage: (data: Record<string, unknown>) => void) => {
    workerRef.current?.terminate();
    const w = new Worker(new URL('../workers/dynamicsWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev) => onMessage(ev.data as Record<string, unknown>);
    w.onerror = () => {
      setComputing(false);
      setError('Simulation worker error.');
    };
    workerRef.current = w;
    return w;
  }, []);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  // Auto-run primary simulation when active or parameters change
  useEffect(() => {
    if (!active) return;
    const id = ++reqIdRef.current;
    queueMicrotask(() => {
      if (id !== reqIdRef.current) return;
      setComputing(true);
      setError('');
      setPoincare(null);
    });
    const paramNames = params.map((p) => p.name);
    const paramValues = params.map((p) => p.value);

    const w = spawnWorker((data) => {
      if ((data.id as number) !== reqIdRef.current) return;
      setComputing(false);
      if (!data.ok) {
        setError((data.error as string) || 'Simulation failed.');
        return;
      }
      if (data.task === 'ode') {
        setOdeMain(data.main as OdeRunResult);
        setOdeExtras(data.extras as OdeRunResult[]);
        setOdePerturbed((data.perturbed as OdeRunResult) ?? null);
        setDivergence((data.divergence as Float64Array) ?? null);
      } else if (data.task === 'map') {
        setMapResult(data.result as DiscreteMapResult);
      }
    });

    if (kind === 'ode') {
      w.postMessage({
        id,
        task: 'ode',
        primary: { equations, varNames, paramNames, paramValues, initial, solver, t0, tEnd, dt, tol },
        extraInitials,
        perturbation,
      });
    } else {
      w.postMessage({
        id,
        task: 'map',
        config: { equations, varNames, paramNames, paramValues, initial, iterations, transient },
      });
    }
  }, [active, kind, varNames, equations, initial, extraInitials, perturbation, params, solver, t0, tEnd, dt, tol, iterations, transient, spawnWorker]);

  const selectPreset = useCallback((p: DynamicalPreset) => {
    setPresetId(p.id);
    setKind(p.kind);
    setVarNames(p.varNames);
    setEquations(p.equations);
    setInitial(p.initial);
    setExtraInitials([]);
    setPerturbation(0);
    setParams(p.params);
    setSolver(p.solver);
    setT0(p.t0);
    setTEnd(p.tEnd);
    setDt(p.dt);
    setTol(p.tol);
    setIterations(p.iterations);
    setTransient(p.transient);
    setProjection(p.projection);
    setSweepParamIdx(0);
    setPMin(p.params[0]?.min ?? 0);
    setPMax(p.params[0]?.max ?? 4);
    setPoincareVar(p.poincareVar ?? Math.min(2, p.varNames.length - 1));
    setPoincareVal(p.poincareValue ?? 0);
    setBifurcation(null);
    setLyapunov(null);
    setPoincare(null);
    setEquilibria([]);
    setManifolds([]);
    setBasin(null);
    setDimensions(null);
    setRecurrence(null);
    setVectorField(null);
    setSubView(p.kind === 'map' ? 'cobweb' : 'phase');
  }, []);

  const runBifurcation = useCallback(() => {
    if (!params.length) return;
    const id = ++reqIdRef.current;
    setComputing(true);
    setSubView('bifurcation');
    const spIdx = Math.min(sweepParamIdx, params.length - 1);
    const w = spawnWorker((data) => {
      if ((data.id as number) !== reqIdRef.current) return;
      setComputing(false);
      if (data.ok && data.task === 'bifurcation') {
        const res = data.result as { points: Float32Array; count: number };
        setBifurcation({
          ...res,
          paramName: params[spIdx].name,
          varName: varNames[Math.max(0, projection[0])] || varNames[0],
        });
      }
    });
    w.postMessage({
      id,
      task: 'bifurcation',
      config: {
        kind,
        equations,
        varNames,
        paramNames: params.map((p) => p.name),
        paramValues: params.map((p) => p.value),
        initial,
        sweepParamIndex: spIdx,
        pMin,
        pMax,
        resolution: kind === 'map' ? 500 : 140,
        targetVarIndex: Math.max(0, projection[0]),
        iterations: 300,
        transient: 120,
      },
    });
  }, [params, sweepParamIdx, varNames, projection, kind, equations, initial, pMin, pMax, spawnWorker]);

  const runLyapunov = useCallback(() => {
    if (kind !== 'ode') return;
    const id = ++reqIdRef.current;
    setComputing(true);
    setSubView('diagnostics');
    const w = spawnWorker((data) => {
      if ((data.id as number) !== reqIdRef.current) return;
      setComputing(false);
      if (data.ok && data.task === 'lyapunov') {
        setLyapunov(
          data.result as {
            times: Float64Array;
            lambdas: Float64Array;
            largest: number;
            interpretation: string;
            spectrum?: number[];
            kaplanYorkeDim?: number;
          },
        );
      }
    });
    w.postMessage({
      id,
      task: 'lyapunov',
      config: {
        equations,
        varNames,
        paramNames: params.map((p) => p.name),
        paramValues: params.map((p) => p.value),
        initial,
        t0,
        tEnd: Math.max(tEnd, t0 + 30),
        dt: Math.min(0.02, dt),
        perturbation: 1e-6,
        renormSteps: 10,
        transientTime: Math.min(5, (tEnd - t0) * 0.2),
      },
    });
  }, [kind, equations, varNames, params, initial, t0, tEnd, dt, spawnWorker]);

  const runPoincare = useCallback(() => {
    if (kind !== 'ode' || !odeMain) return;
    const id = ++reqIdRef.current;
    setComputing(true);
    setSubView('diagnostics');
    const w = spawnWorker((data) => {
      if ((data.id as number) !== reqIdRef.current) return;
      setComputing(false);
      if (data.ok && data.task === 'poincare') {
        setPoincare(data.result as { crossings: Float64Array; returnMap: Float32Array; crossingCount: number });
      }
    });
    const uVar = poincareVar === 0 ? Math.min(1, varNames.length - 1) : 0;
    const vVar = poincareVar === 1 ? Math.min(2, varNames.length - 1) : Math.min(1, varNames.length - 1);
    w.postMessage({
      id,
      task: 'poincare',
      config: {
        states: odeMain.states,
        dim: odeMain.dim,
        count: odeMain.count,
        sectionVar: poincareVar,
        sectionValue: poincareVal,
        direction: poincareDir,
        transientFraction: 0.15,
        uVar,
        vVar,
      },
    });
  }, [kind, odeMain, poincareVar, poincareVal, poincareDir, varNames.length, spawnWorker]);

  const runEquilibria = useCallback(() => {
    if (kind !== 'ode') return;
    const id = ++reqIdRef.current;
    setComputing(true);
    const w = spawnWorker((data) => {
      if ((data.id as number) !== reqIdRef.current) return;
      setComputing(false);
      if (data.ok && data.task === 'equilibria') {
        setEquilibria(data.result as EquilibriumInfo[]);
      }
    });
    w.postMessage({
      id,
      task: 'equilibria',
      config: {
        equations,
        varNames,
        paramNames: params.map((p) => p.name),
        paramValues: params.map((p) => p.value),
        initial,
      },
    });
  }, [kind, equations, varNames, params, initial, spawnWorker]);

  const toggleVectorField = useCallback(() => {
    const next = !showVectorField;
    setShowVectorField(next);
    if (!next || kind !== 'ode') {
      setVectorField(null);
      return;
    }
    const id = ++reqIdRef.current;
    const w = spawnWorker((data) => {
      if ((data.id as number) === reqIdRef.current && data.ok && data.task === 'vectorField') {
        setVectorField(data.result as VectorFieldResult);
      }
    });
    w.postMessage({
      id,
      task: 'vectorField',
      config: {
        equations,
        varNames,
        paramNames: params.map((p) => p.name),
        paramValues: params.map((p) => p.value),
        baseState: initial,
        projection,
        bounds: { cx: 0, cy: 0, cz: 0, radius: 15 },
        is3D: projection[2] >= 0 && varNames.length >= 3,
      },
    });
  }, [showVectorField, kind, equations, varNames, params, initial, projection, spawnWorker]);

  const runManifolds = useCallback(() => {
    if (kind !== 'ode') return;
    const id = ++reqIdRef.current;
    setComputing(true);
    setSubView('phase');
    const w = spawnWorker((data) => {
      if ((data.id as number) !== reqIdRef.current) return;
      setComputing(false);
      if (data.ok && data.task === 'manifolds') {
        setManifolds(data.result as Array<{ kind: 'stable' | 'unstable'; states: Float64Array; dim: number; count: number }>);
      }
    });
    w.postMessage({
      id,
      task: 'manifolds',
      config: { equations, varNames, paramNames: params.map((p) => p.name), paramValues: params.map((p) => p.value), initial, dt },
    });
  }, [kind, equations, varNames, params, initial, dt, spawnWorker]);

  const runBasin = useCallback(() => {
    if (kind !== 'ode') return;
    const id = ++reqIdRef.current;
    setComputing(true);
    setSubView('basin');
    const w = spawnWorker((data) => {
      if ((data.id as number) !== reqIdRef.current) return;
      setComputing(false);
      if (data.ok && data.task === 'basin') {
        setBasin(data.result as { grid: Int16Array; size: number; attractorCount: number });
      }
    });
    w.postMessage({
      id,
      task: 'basin',
      config: {
        equations,
        varNames,
        paramNames: params.map((p) => p.name),
        paramValues: params.map((p) => p.value),
        baseState: initial,
        projection,
        bounds: { cx: 0, cy: 0, radius: 6 },
      },
    });
  }, [kind, equations, varNames, params, initial, projection, spawnWorker]);

  const runDimensions = useCallback(() => {
    if (kind !== 'ode' || !odeMain) return;
    const id = ++reqIdRef.current;
    setComputing(true);
    setSubView('diagnostics');
    const w = spawnWorker((data) => {
      if ((data.id as number) !== reqIdRef.current) return;
      setComputing(false);
      if (data.ok && data.task === 'dimensions') {
        setDimensions(data.result as { boxDim: number; corrDim: number; freqs: Float32Array; mags: Float32Array });
      }
    });
    w.postMessage({
      id,
      task: 'dimensions',
      config: {
        states: odeMain.states,
        times: odeMain.times,
        dim: odeMain.dim,
        count: odeMain.count,
        varIdx: Math.max(0, projection[0]),
      },
    });
  }, [kind, odeMain, projection, spawnWorker]);

  const runRecurrence = useCallback(() => {
    if (kind !== 'ode' || !odeMain) return;
    const id = ++reqIdRef.current;
    setComputing(true);
    setSubView('recurrence');
    const w = spawnWorker((data) => {
      if ((data.id as number) !== reqIdRef.current) return;
      setComputing(false);
      if (data.ok && data.task === 'recurrence') {
        setRecurrence(data.result as { matrix: Uint8Array; size: number; recurrenceRate: number });
      }
    });
    w.postMessage({
      id,
      task: 'recurrence',
      config: {
        states: odeMain.states,
        dim: odeMain.dim,
        count: odeMain.count,
      },
    });
  }, [kind, odeMain, spawnWorker]);

  const addVariable = useCallback(() => {
    if (varNames.length >= 6) return;
    const nextName = `x${varNames.length + 1}`;
    if (varNames.includes(nextName)) return;
    setVarNames((prev) => [...prev, nextName]);
    setEquations((prev) => [...prev, '0']);
    setInitial((prev) => [...prev, 0]);
  }, [varNames]);

  const removeLastVariable = useCallback(() => {
    if (varNames.length <= 1) return;
    setVarNames((prev) => prev.slice(0, -1));
    setEquations((prev) => prev.slice(0, -1));
    setInitial((prev) => prev.slice(0, -1));
    setProjection((prev) => [
      Math.min(prev[0], varNames.length - 2),
      Math.min(prev[1], varNames.length - 2),
      prev[2] >= varNames.length - 1 ? -1 : prev[2],
    ]);
  }, [varNames.length]);

  const addParameter = useCallback(() => {
    const candidates = ['a', 'b', 'c', 'd', 'k', 'm', 'r', 'w'];
    const name = candidates.find((c) => !params.some((p) => p.name === c) && !varNames.includes(c)) || `p${params.length + 1}`;
    setParams((prev) => [...prev, { name, value: 1, min: -5, max: 5, step: 0.1 }]);
  }, [params, varNames]);

  const removeParameter = useCallback((idx: number) => {
    setParams((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  return {
    presetId,
    selectPreset,
    kind,
    setKind,
    varNames,
    equations,
    setEquation: (idx: number, val: string) => setEquations((prev) => prev.map((e, i) => (i === idx ? val : e))),
    initial,
    setInitialVal: (idx: number, val: number) => setInitial((prev) => prev.map((v, i) => (i === idx ? val : v))),
    extraInitials,
    addExtraInitial: () => setExtraInitials((prev) => [...prev, initial.map((v, i) => (i === 0 ? v + 0.5 : v))]),
    removeExtraInitial: (idx: number) => setExtraInitials((prev) => prev.filter((_, i) => i !== idx)),
    perturbation,
    setPerturbation,
    params,
    setParamVal: (idx: number, val: number) =>
      setParams((prev) => prev.map((p, i) => (i === idx ? { ...p, value: val } : p))),
    solver,
    setSolver,
    t0,
    tEnd,
    dt,
    tol,
    setTimeConfig: (patch: Partial<{ t0: number; tEnd: number; dt: number; tol: number }>) => {
      if (patch.t0 !== undefined) setT0(patch.t0);
      if (patch.tEnd !== undefined) setTEnd(patch.tEnd);
      if (patch.dt !== undefined) setDt(patch.dt);
      if (patch.tol !== undefined) setTol(patch.tol);
    },
    iterations,
    transient,
    setMapConfig: (patch: Partial<{ iterations: number; transient: number }>) => {
      if (patch.iterations !== undefined) setIterations(patch.iterations);
      if (patch.transient !== undefined) setTransient(patch.transient);
    },
    projection,
    setProjection,
    subView,
    setSubView,
    sweepParamIdx,
    setSweepParamIdx: (idx: number) => {
      setSweepParamIdx(idx);
      const p = params[idx];
      if (p) {
        setPMin(p.min);
        setPMax(p.max);
      }
    },
    pMin,
    pMax,
    setSweepRange: (min: number, max: number) => {
      setPMin(min);
      setPMax(max);
    },
    poincareVar,
    poincareVal,
    poincareDir,
    setPoincareDir,
    setPoincareConfig: (v: number, val: number) => {
      setPoincareVar(v);
      setPoincareVal(val);
    },
    computing,
    error,
    odeMain,
    odeExtras,
    odePerturbed,
    divergence,
    mapResult,
    bifurcation,
    lyapunov,
    poincare,
    equilibria,
    showVectorField,
    vectorField,
    manifolds,
    basin,
    dimensions,
    recurrence,
    runBifurcation,
    runLyapunov,
    runPoincare,
    runEquilibria,
    toggleVectorField,
    runManifolds,
    runBasin,
    runDimensions,
    runRecurrence,
    addVariable,
    removeLastVariable,
    addParameter,
    removeParameter,
  };
}
