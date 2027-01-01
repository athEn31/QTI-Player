import {
  analyzeEquilibria,
  computeBasinOfAttraction,
  computeBifurcation,
  computeLyapunovSpectrum,
  computePoincare,
  computeRecurrencePlot,
  computeSaddleManifolds,
  computeVectorField,
  estimateDimensionsAndSpectrum,
  estimateLyapunov,
  iterateDiscreteMap,
  solveOdeSystem,
  type OdeRunConfig,
} from '../utils/dynamicsSolvers';

export type DynamicsWorkerRequest =
  | { id: number; task: 'ode'; primary: OdeRunConfig; extraInitials: number[][]; perturbation?: number }
  | {
      id: number;
      task: 'map';
      config: {
        equations: string[];
        varNames: string[];
        paramNames: string[];
        paramValues: number[];
        initial: number[];
        iterations: number;
        transient: number;
      };
    }
  | {
      id: number;
      task: 'bifurcation';
      config: Parameters<typeof computeBifurcation>[0];
    }
  | {
      id: number;
      task: 'lyapunov';
      config: Parameters<typeof estimateLyapunov>[0];
    }
  | {
      id: number;
      task: 'poincare';
      config: Parameters<typeof computePoincare>[0];
    }
  | {
      id: number;
      task: 'equilibria';
      config: Parameters<typeof analyzeEquilibria>[0];
    }
  | {
      id: number;
      task: 'vectorField';
      config: Parameters<typeof computeVectorField>[0];
    }
  | {
      id: number;
      task: 'manifolds';
      config: Parameters<typeof computeSaddleManifolds>[0];
    }
  | {
      id: number;
      task: 'basin';
      config: Parameters<typeof computeBasinOfAttraction>[0];
    }
  | {
      id: number;
      task: 'dimensions';
      config: Parameters<typeof estimateDimensionsAndSpectrum>[0];
    }
  | {
      id: number;
      task: 'recurrence';
      config: Parameters<typeof computeRecurrencePlot>[0];
    };

self.onmessage = (e: MessageEvent<DynamicsWorkerRequest>) => {
  const msg = e.data;
  try {
    if (msg.task === 'ode') {
      const main = solveOdeSystem(msg.primary);
      const extras = msg.extraInitials.map((init) =>
        solveOdeSystem({ ...msg.primary, initial: init }),
      );
      let perturbed: ReturnType<typeof solveOdeSystem> | null = null;
      let divergence: Float64Array | null = null;
      if (msg.perturbation && msg.perturbation > 0) {
        const pInit = [...msg.primary.initial];
        pInit[0] += msg.perturbation;
        perturbed = solveOdeSystem({ ...msg.primary, initial: pInit });
        const len = Math.min(main.count, perturbed.count);
        divergence = new Float64Array(len);
        const dim = main.dim;
        for (let i = 0; i < len; i++) {
          let s = 0;
          for (let d = 0; d < dim; d++) {
            const diff = perturbed.states[i * dim + d] - main.states[i * dim + d];
            s += diff * diff;
          }
          divergence[i] = Math.sqrt(s);
        }
      }
      self.postMessage({ id: msg.id, task: 'ode', ok: true, main, extras, perturbed, divergence });
      return;
    }

    if (msg.task === 'map') {
      const result = iterateDiscreteMap(msg.config);
      self.postMessage({ id: msg.id, task: 'map', ok: true, result });
      return;
    }

    if (msg.task === 'bifurcation') {
      const result = computeBifurcation(msg.config);
      self.postMessage({ id: msg.id, task: 'bifurcation', ok: true, result });
      return;
    }

    if (msg.task === 'lyapunov') {
      const result = estimateLyapunov(msg.config);
      const spec = computeLyapunovSpectrum(msg.config);
      self.postMessage({ id: msg.id, task: 'lyapunov', ok: true, result: { ...result, ...spec } });
      return;
    }

    if (msg.task === 'poincare') {
      const result = computePoincare(msg.config);
      self.postMessage({ id: msg.id, task: 'poincare', ok: true, result });
      return;
    }

    if (msg.task === 'equilibria') {
      const result = analyzeEquilibria(msg.config);
      self.postMessage({ id: msg.id, task: 'equilibria', ok: true, result });
      return;
    }

    if (msg.task === 'vectorField') {
      const result = computeVectorField(msg.config);
      self.postMessage({ id: msg.id, task: 'vectorField', ok: true, result });
      return;
    }

    if (msg.task === 'manifolds') {
      const result = computeSaddleManifolds(msg.config);
      self.postMessage({ id: msg.id, task: 'manifolds', ok: true, result });
      return;
    }

    if (msg.task === 'basin') {
      const result = computeBasinOfAttraction(msg.config);
      self.postMessage({ id: msg.id, task: 'basin', ok: true, result });
      return;
    }

    if (msg.task === 'dimensions') {
      const result = estimateDimensionsAndSpectrum(msg.config);
      self.postMessage({ id: msg.id, task: 'dimensions', ok: true, result });
      return;
    }

    if (msg.task === 'recurrence') {
      const result = computeRecurrencePlot(msg.config);
      self.postMessage({ id: msg.id, task: 'recurrence', ok: true, result });
    }
  } catch (err) {
    self.postMessage({
      id: msg.id,
      task: msg.task,
      ok: false,
      error: err instanceof Error ? err.message : 'Simulation failed.',
    });
  }
};
