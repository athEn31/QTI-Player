import {
  Activity,
  ChevronDown,
  Cpu,
  Crosshair,
  FunctionSquare,
  GitBranch,
  Grid,
  Keyboard,
  Minus,
  Plus,
  Sliders,
  Target,
  Trash2,
  Wind,
} from 'lucide-react';
import { CustomSelect } from './CustomSelect';
import './DynamicsPanel.css';
import {
  DYNAMICAL_PRESETS,
  type DynamicalPreset,
  type DynParam,
  type OdeSolverId,
  type SystemKind,
} from '../utils/dynamicsPresets';
import type { EquilibriumInfo } from '../utils/dynamicsSolvers';

interface DynamicsPanelProps {
  presetId: string;
  onSelectPreset: (p: DynamicalPreset) => void;
  kind: SystemKind;
  onKindChange: (k: SystemKind) => void;
  varNames: string[];
  equations: string[];
  onEquationChange: (idx: number, val: string) => void;
  initial: number[];
  onInitialChange: (idx: number, val: number) => void;
  extraInitials: number[][];
  onAddExtraInitial: () => void;
  onRemoveExtraInitial: (idx: number) => void;
  perturbation: number;
  onPerturbationChange: (v: number) => void;
  params: DynParam[];
  onParamChange: (idx: number, val: number) => void;
  solver: OdeSolverId;
  onSolverChange: (s: OdeSolverId) => void;
  t0: number;
  tEnd: number;
  dt: number;
  tol: number;
  onTimeConfigChange: (patch: Partial<{ t0: number; tEnd: number; dt: number; tol: number }>) => void;
  iterations: number;
  transient: number;
  onMapConfigChange: (patch: Partial<{ iterations: number; transient: number }>) => void;
  projection: [number, number, number];
  onProjectionChange: (p: [number, number, number]) => void;
  warning?: string;
  sweepParamIdx: number;
  onSweepParamIdxChange: (idx: number) => void;
  pMin: number;
  pMax: number;
  onSweepRangeChange: (min: number, max: number) => void;
  onRunBifurcation: () => void;
  onRunLyapunov: () => void;
  onRunPoincare: () => void;
  onRunEquilibria: () => void;
  poincareVar: number;
  poincareVal: number;
  poincareDir: 'positive' | 'negative' | 'both';
  onPoincareDirChange: (d: 'positive' | 'negative' | 'both') => void;
  onPoincareConfigChange: (v: number, val: number) => void;
  equilibria: EquilibriumInfo[];
  showVectorField: boolean;
  onToggleVectorField: () => void;
  onRunManifolds: () => void;
  onRunBasin: () => void;
  onRunDimensions: () => void;
  onAddVariable: () => void;
  onRemoveVariable: () => void;
  onAddParameter: () => void;
  onRemoveParameter: (idx: number) => void;
  onOpenMathKeyboard?: (inputId: string, label: string) => void;
}

export function DynamicsPanel(props: DynamicsPanelProps) {
  const {
    presetId,
    onSelectPreset,
    kind,
    onKindChange,
    varNames,
    equations,
    onEquationChange,
    initial,
    onInitialChange,
    extraInitials,
    onAddExtraInitial,
    onRemoveExtraInitial,
    perturbation,
    onPerturbationChange,
    params,
    onParamChange,
    solver,
    onSolverChange,
    t0,
    tEnd,
    dt,
    tol,
    onTimeConfigChange,
    iterations,
    transient,
    onMapConfigChange,
    projection,
    onProjectionChange,
    warning,
    sweepParamIdx,
    onSweepParamIdxChange,
    pMin,
    pMax,
    onSweepRangeChange,
    onRunBifurcation,
    onRunLyapunov,
    onRunPoincare,
    onRunEquilibria,
    poincareVar,
    poincareVal,
    poincareDir,
    onPoincareDirChange,
    onPoincareConfigChange,
    equilibria,
    showVectorField,
    onToggleVectorField,
    onRunManifolds,
    onRunBasin,
    onRunDimensions,
    onAddVariable,
    onRemoveVariable,
    onAddParameter,
    onRemoveParameter,
    onOpenMathKeyboard,
  } = props;

  return (
    <div className="dyn-panel">
      <div className="dyn-setup">
        <div className="dyn-field">
          <span>System preset</span>
          <CustomSelect
            ariaLabel="Preset dynamical system"
            value={presetId}
            options={DYNAMICAL_PRESETS.map((p) => ({
              value: p.id,
              label: `${p.name} (${p.category})`,
            }))}
            onChange={(id) => {
              const found = DYNAMICAL_PRESETS.find((p) => p.id === id);
              if (found) onSelectPreset(found);
            }}
          />
        </div>
        <div className="dyn-field">
          <span>System type</span>
          <CustomSelect
            ariaLabel="System type"
            value={kind}
            options={[
              { value: 'ode', label: 'Continuous ODEs' },
              { value: 'map', label: 'Discrete Iterative Map' },
            ]}
            onChange={(v) => onKindChange(v as SystemKind)}
          />
        </div>
      </div>

      <details className="dyn-section" open>
        <summary>
          <span className="dyn-summary-title">
            <FunctionSquare size={14} aria-hidden="true" />
            <span>{kind === 'ode' ? 'Differential equations' : 'Recurrence relations'}</span>
          </span>
          <ChevronDown size={15} className="dyn-chevron" aria-hidden="true" />
        </summary>
        <div className="dyn-section-body">
          <div className="dyn-inline-actions">
            <span className="dyn-sub-note">{varNames.length} state {varNames.length === 1 ? 'variable' : 'variables'}</span>
            <div className="dyn-mini-btns">
              <button type="button" className="dyn-mini-btn" title="Add state variable" aria-label="Add state variable" onClick={onAddVariable}>
                <Plus size={13} />
              </button>
              <button type="button" className="dyn-mini-btn" title="Remove last variable" aria-label="Remove last variable" onClick={onRemoveVariable}>
                <Minus size={13} />
              </button>
            </div>
          </div>
          <div className="dyn-eq-list">
            {varNames.map((v, i) => {
              const eqId = `dyn-eq-${v}`;
              const eqLabel = kind === 'ode' ? `d${v}/dt` : `${v}ₙ₊₁`;
              return (
                <div key={v} className="dyn-eq-row">
                  <label htmlFor={eqId}>{eqLabel} =</label>
                  <div className="graph-math-input-wrap">
                    <input
                      id={eqId}
                      type="text"
                      value={equations[i] ?? ''}
                      spellCheck={false}
                      onChange={(e) => onEquationChange(i, e.target.value)}
                    />
                    {onOpenMathKeyboard && (
                      <button
                        type="button"
                        className="graph-kb-trigger"
                        aria-label={`Open math keyboard for ${eqLabel}`}
                        title="Math keyboard"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => onOpenMathKeyboard(eqId, eqLabel)}
                      >
                        <Keyboard size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </details>

      <details className="dyn-section" open>
        <summary>
          <span className="dyn-summary-title">
            <Crosshair size={14} aria-hidden="true" />
            <span>Initial conditions</span>
          </span>
          <ChevronDown size={15} className="dyn-chevron" aria-hidden="true" />
        </summary>
        <div className="dyn-section-body">
          <div className="dyn-inline-actions">
            <span className="dyn-sub-note">Primary trajectory</span>
            <button type="button" className="dyn-mini-btn" title="Add trajectory IC" aria-label="Add trajectory IC" onClick={onAddExtraInitial}>
              <Plus size={13} />
            </button>
          </div>
          <div className="dyn-grid-2">
            {varNames.map((v, i) => (
              <label key={v} className="dyn-compact-field">
                <span>{v}₀</span>
                <input
                  type="number"
                  step="any"
                  value={initial[i] ?? 0}
                  onChange={(e) => onInitialChange(i, e.target.valueAsNumber || 0)}
                />
              </label>
            ))}
          </div>
          {extraInitials.map((ex, idx) => (
            <div key={idx} className="dyn-extra-ic">
              <span>IC #{idx + 2}: ({ex.slice(0, 3).map((n) => n.toFixed(2)).join(', ')}{ex.length > 3 ? ', …' : ''})</span>
              <button type="button" className="dyn-icon-plain" onClick={() => onRemoveExtraInitial(idx)} aria-label="Remove trajectory">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          {kind === 'ode' && (
            <div className="dyn-slider-block">
              <span className="dyn-slider-name">Perturbation δ₀</span>
              <div className="dyn-slider-inline">
                <input
                  type="range"
                  min="0"
                  max="0.01"
                  step="0.0001"
                  value={perturbation}
                  aria-label="Perturbation"
                  onChange={(e) => onPerturbationChange(+e.target.value)}
                />
                <span className="dyn-slider-val">{perturbation === 0 ? 'Off' : perturbation.toExponential(1)}</span>
              </div>
            </div>
          )}
        </div>
      </details>

      <details className="dyn-section" open>
        <summary>
          <span className="dyn-summary-title">
            <Sliders size={14} aria-hidden="true" />
            <span>Parameters ({params.length})</span>
          </span>
          <ChevronDown size={15} className="dyn-chevron" aria-hidden="true" />
        </summary>
        <div className="dyn-section-body">
          <div className="dyn-inline-actions">
            <span className="dyn-sub-note">Live parameter sliders</span>
            <button type="button" className="dyn-mini-btn" title="Add parameter" aria-label="Add parameter" onClick={onAddParameter}>
              <Plus size={13} />
            </button>
          </div>
          {params.map((p, i) => (
            <div key={p.name} className="dyn-slider-block">
              <span className="dyn-slider-name">{p.name}</span>
              <div className="dyn-slider-inline">
                <input
                  type="range"
                  min={p.min}
                  max={p.max}
                  step={p.step}
                  value={p.value}
                  aria-label={p.name}
                  onChange={(e) => onParamChange(i, +e.target.value)}
                />
                <span className="dyn-slider-val">{Number(p.value.toPrecision(4))}</span>
                <button
                  type="button"
                  className="dyn-icon-plain"
                  title={`Remove ${p.name}`}
                  aria-label={`Remove ${p.name}`}
                  onClick={() => onRemoveParameter(i)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </details>

      <details className="dyn-section">
        <summary>
          <span className="dyn-summary-title">
            <Cpu size={14} aria-hidden="true" />
            <span>{kind === 'ode' ? 'Solver & Projection' : 'Iteration & Projection'}</span>
          </span>
          <ChevronDown size={15} className="dyn-chevron" aria-hidden="true" />
        </summary>
        <div className="dyn-section-body">
          {kind === 'ode' ? (
            <>
              <div className="dyn-field">
                <span>Numerical solver</span>
                <CustomSelect
                  ariaLabel="Numerical solver"
                  value={solver}
                  options={[
                    { value: 'RK45', label: 'RK45 (Adaptive, Default)' },
                    { value: 'RK4', label: 'RK4 (4th Order)' },
                    { value: 'RK2', label: 'RK2 (Midpoint)' },
                    { value: 'Euler', label: 'Euler (1st Order)' },
                    { value: 'Verlet', label: 'Verlet (Symplectic)' },
                    { value: 'Implicit', label: 'Implicit (Stiff)' },
                  ]}
                  onChange={(v) => onSolverChange(v as OdeSolverId)}
                />
              </div>
              {warning && <p className="worksheet-help dyn-warn">{warning}</p>}
              <div className="dyn-grid-2">
                <label className="dyn-compact-field">
                  <span>t₀</span>
                  <input type="number" step="any" value={t0} onChange={(e) => onTimeConfigChange({ t0: e.target.valueAsNumber || 0 })} />
                </label>
                <label className="dyn-compact-field">
                  <span>tEnd</span>
                  <input type="number" step="any" value={tEnd} onChange={(e) => onTimeConfigChange({ tEnd: Math.max(t0 + 0.1, e.target.valueAsNumber || 10) })} />
                </label>
                <label className="dyn-compact-field">
                  <span>dt</span>
                  <input type="number" step="0.001" min="0.0001" value={dt} onChange={(e) => onTimeConfigChange({ dt: Math.max(0.0001, e.target.valueAsNumber || 0.01) })} />
                </label>
                <label className="dyn-compact-field">
                  <span>Tolerance</span>
                  <input type="number" step="any" value={tol} onChange={(e) => onTimeConfigChange({ tol: Math.max(1e-9, e.target.valueAsNumber || 1e-6) })} />
                </label>
              </div>
            </>
          ) : (
            <div className="dyn-grid-2">
              <label className="dyn-compact-field">
                <span>Iterations</span>
                <input type="number" min="10" max="20000" value={iterations} onChange={(e) => onMapConfigChange({ iterations: Math.max(10, e.target.valueAsNumber || 100) })} />
              </label>
              <label className="dyn-compact-field">
                <span>Transient</span>
                <input type="number" min="0" max="5000" value={transient} onChange={(e) => onMapConfigChange({ transient: Math.max(0, e.target.valueAsNumber || 0) })} />
              </label>
            </div>
          )}

          <div className="dyn-proj-grid">
            <div className="dyn-compact-field">
              <span>X Axis</span>
              <CustomSelect
                ariaLabel="X projection"
                value={String(projection[0])}
                options={varNames.map((v, i) => ({ value: String(i), label: v }))}
                onChange={(val) => onProjectionChange([+val, projection[1], projection[2]])}
              />
            </div>
            <div className="dyn-compact-field">
              <span>Y Axis</span>
              <CustomSelect
                ariaLabel="Y projection"
                value={String(projection[1])}
                options={varNames.map((v, i) => ({ value: String(i), label: v }))}
                onChange={(val) => onProjectionChange([projection[0], +val, projection[2]])}
              />
            </div>
            {kind === 'ode' && varNames.length >= 3 && (
              <div className="dyn-compact-field">
                <span>Z Axis</span>
                <CustomSelect
                  ariaLabel="Z projection"
                  value={String(projection[2])}
                  options={[
                    { value: '-1', label: '2D' },
                    ...varNames.map((v, i) => ({ value: String(i), label: v })),
                  ]}
                  onChange={(val) => onProjectionChange([projection[0], projection[1], +val])}
                />
              </div>
            )}
          </div>
        </div>
      </details>

      <details className="dyn-section">
        <summary>
          <span className="dyn-summary-title">
            <Activity size={14} aria-hidden="true" />
            <span>Chaos &amp; Stability Tools</span>
          </span>
          <ChevronDown size={15} className="dyn-chevron" aria-hidden="true" />
        </summary>
        <div className="dyn-section-body">
          {params.length > 0 && (
            <div className="dyn-tool-box">
              <div className="dyn-grid-3">
                <div className="dyn-compact-field">
                  <span>Sweep</span>
                  <CustomSelect
                    ariaLabel="Sweep parameter"
                    value={String(sweepParamIdx)}
                    options={params.map((p, i) => ({ value: String(i), label: p.name }))}
                    onChange={(val) => onSweepParamIdxChange(+val)}
                  />
                </div>
                <label className="dyn-compact-field">
                  <span>Min</span>
                  <input type="number" step="any" value={pMin} onChange={(e) => onSweepRangeChange(e.target.valueAsNumber || 0, pMax)} />
                </label>
                <label className="dyn-compact-field">
                  <span>Max</span>
                  <input type="number" step="any" value={pMax} onChange={(e) => onSweepRangeChange(pMin, e.target.valueAsNumber || 1)} />
                </label>
              </div>
              <button type="button" className="dyn-action-btn" onClick={onRunBifurcation}>
                <GitBranch size={14} aria-hidden="true" />
                <span>Run Bifurcation Sweep</span>
              </button>
            </div>
          )}

          {kind === 'ode' && (
            <>
              <div className="dyn-tool-box">
                <div className="dyn-grid-3">
                  <div className="dyn-compact-field">
                    <span>Section</span>
                    <CustomSelect
                      ariaLabel="Poincaré section variable"
                      value={String(poincareVar)}
                      options={varNames.map((v, i) => ({ value: String(i), label: v }))}
                      onChange={(val) => onPoincareConfigChange(+val, poincareVal)}
                    />
                  </div>
                  <label className="dyn-compact-field">
                    <span>= Value</span>
                    <input type="number" step="any" value={poincareVal} onChange={(e) => onPoincareConfigChange(poincareVar, e.target.valueAsNumber || 0)} />
                  </label>
                  <div className="dyn-compact-field">
                    <span>Crossing</span>
                    <CustomSelect
                      ariaLabel="Crossing direction"
                      value={poincareDir}
                      options={[
                        { value: 'positive', label: 'Positive' },
                        { value: 'negative', label: 'Negative' },
                        { value: 'both', label: 'Both' },
                      ]}
                      onChange={(val) => onPoincareDirChange(val as 'positive' | 'negative' | 'both')}
                    />
                  </div>
                </div>
                <button type="button" className="dyn-action-btn" onClick={onRunPoincare}>
                  <Crosshair size={14} aria-hidden="true" />
                  <span>Compute Poincaré Section</span>
                </button>
              </div>

              <div className="dyn-btn-row">
                <button type="button" className="dyn-action-btn" onClick={onRunLyapunov}>
                  <Activity size={14} aria-hidden="true" />
                  <span>Lyapunov</span>
                </button>
                <button type="button" className="dyn-action-btn" onClick={onRunEquilibria}>
                  <Target size={14} aria-hidden="true" />
                  <span>Equilibria</span>
                </button>
                <button type="button" className="dyn-action-btn" aria-pressed={showVectorField} onClick={onToggleVectorField}>
                  <Wind size={14} aria-hidden="true" />
                  <span>Vector Field</span>
                </button>
                <button type="button" className="dyn-action-btn" onClick={onRunManifolds}>
                  <GitBranch size={14} aria-hidden="true" />
                  <span>Manifolds</span>
                </button>
                <button type="button" className="dyn-action-btn" onClick={onRunBasin}>
                  <Grid size={14} aria-hidden="true" />
                  <span>Basin Map</span>
                </button>
                <button type="button" className="dyn-action-btn" onClick={onRunDimensions}>
                  <Activity size={14} aria-hidden="true" />
                  <span>Dim &amp; FFT</span>
                </button>
              </div>

              {equilibria.length > 0 && (
                <div className="dyn-eq-results">
                  {equilibria.map((eq, idx) => (
                    <div key={idx} className="dyn-eq-card">
                      <strong>({eq.point.map((n) => n.toFixed(2)).join(', ')})</strong>
                      <small>{eq.classification}</small>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </details>
    </div>
  );
}
