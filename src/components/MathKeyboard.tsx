import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Delete, ArrowLeft, ArrowRight, Sparkles, FunctionSquare, Calculator, X, GripHorizontal } from 'lucide-react';
import type { Kind, Mode } from '../utils/graphProject';

export type GraphPreset = {
  id: string;
  mode: Mode;
  title: string;
  subtitle: string;
  objects: Array<{
    kind: Kind;
    name: string;
    formula: string;
    domain?: string;
    color?: string;
  }>;
};

const GRAPH_PRESETS: GraphPreset[] = [
  // 2D Presets
  {
    id: '2d-sine-cosine',
    mode: '2D',
    title: 'Sine & Cosine',
    subtitle: '2*sin(x) & 2*cos(x)',
    objects: [
      { kind: 'Function', name: 'Sine', formula: '2*sin(x)', domain: '', color: '#2860ce' },
      { kind: 'Function', name: 'Cosine', formula: '2*cos(x)', domain: '', color: '#d14856' },
    ],
  },
  {
    id: '2d-rose',
    mode: '2D',
    title: 'Polar Rose',
    subtitle: 'r(t) = 4*cos(5*t)',
    objects: [
      { kind: 'Polar', name: '5-Petal Rose', formula: '4*cos(5*t)', domain: '0, 2*pi', color: '#8646bd' },
    ],
  },
  {
    id: '2d-heart',
    mode: '2D',
    title: 'Heart Curve',
    subtitle: 'Parametric heart',
    objects: [
      {
        kind: 'Parametric',
        name: 'Heart',
        formula: '0.25*(16*sin(t)^3); 0.25*(13*cos(t) - 5*cos(2*t) - 2*cos(3*t) - cos(4*t))',
        domain: '0, 2*pi',
        color: '#d14856',
      },
    ],
  },
  {
    id: '2d-lissajous',
    mode: '2D',
    title: 'Lissajous Knot',
    subtitle: '4*sin(3*t); 4*sin(4*t)',
    objects: [
      {
        kind: 'Parametric',
        name: 'Lissajous',
        formula: '4*sin(3*t); 4*sin(4*t)',
        domain: '0, 2*pi',
        color: '#078572',
      },
    ],
  },
  {
    id: '2d-circle-hyperbola',
    mode: '2D',
    title: 'Conic Intersection',
    subtitle: 'x^2 + y^2 = 9 & x^2 - y^2 = 4',
    objects: [
      { kind: 'Implicit', name: 'Circle', formula: 'x^2 + y^2 = 9', domain: '', color: '#2860ce' },
      { kind: 'Implicit', name: 'Hyperbola', formula: 'x^2 - y^2 = 4', domain: '', color: '#bc6408' },
    ],
  },
  {
    id: '2d-piecewise',
    mode: '2D',
    title: 'Piecewise Wave',
    subtitle: 'if(x < 0, -x, sin(2*x)*2)',
    objects: [
      {
        kind: 'Function',
        name: 'Piecewise',
        formula: 'if(x < 0, -x/2, 2*sin(2*x))',
        domain: '-6, 6',
        color: '#183252',
      },
    ],
  },

  // 3D Presets
  {
    id: '3d-ripple',
    mode: '3D',
    title: '3D Ripple',
    subtitle: 'z = 2*sin(sqrt(x^2 + y^2))',
    objects: [
      {
        kind: 'Surface',
        name: 'Ripple',
        formula: '2*sin(sqrt(x^2 + y^2))',
        domain: '-6, 6, -6, 6',
        color: '#2860ce',
      },
    ],
  },
  {
    id: '3d-saddle',
    mode: '3D',
    title: 'Hyperbolic Saddle',
    subtitle: 'z = (x^2 - y^2)/4',
    objects: [
      {
        kind: 'Surface',
        name: 'Saddle',
        formula: '(x^2 - y^2)/4',
        domain: '-4, 4, -4, 4',
        color: '#078572',
      },
    ],
  },
  {
    id: '3d-gyroid',
    mode: '3D',
    title: 'Gyroid Surface',
    subtitle: 'sin(x)cos(y)+sin(y)cos(z)+sin(z)cos(x)=0',
    objects: [
      {
        kind: 'Implicit',
        name: 'Gyroid',
        formula: 'sin(x)*cos(y) + sin(y)*cos(z) + sin(z)*cos(x) = 0',
        domain: '-4, 4, -4, 4, -4, 4',
        color: '#8646bd',
      },
    ],
  },
  {
    id: '3d-mobius',
    mode: '3D',
    title: 'Möbius Strip',
    subtitle: 'Parametric (u, v) surface',
    objects: [
      {
        kind: 'Parametric',
        name: 'Möbius Strip',
        formula: '(3 + v*cos(u/2))*cos(u); (3 + v*cos(u/2))*sin(u); v*sin(u/2)',
        domain: '0, 2*pi, -1, 1',
        color: '#d14856',
      },
    ],
  },
  {
    id: '3d-helix',
    mode: '3D',
    title: '3D Helix',
    subtitle: '3*cos(t); 3*sin(t); t/2',
    objects: [
      {
        kind: 'Parametric',
        name: 'Helix',
        formula: '3*cos(t); 3*sin(t); t/2',
        domain: '-2*pi, 2*pi',
        color: '#bc6408',
      },
    ],
  },
  {
    id: '3d-torus',
    mode: '3D',
    title: 'Torus',
    subtitle: '(sqrt(x^2+y^2)-2.5)^2 + z^2 = 0.8^2',
    objects: [
      {
        kind: 'Implicit',
        name: 'Torus',
        formula: '(sqrt(x^2 + y^2) - 2.5)^2 + z^2 = 0.64',
        domain: '-4, 4, -4, 4, -4, 4',
        color: '#2860ce',
      },
    ],
  },
];

type KeyboardTab = 'math' | 'forms' | 'presets';

type KeyDef = {
  label: string;
  insert: string;
  cursorOffset?: number;
  title?: string;
  variant?: 'accent' | 'op' | 'var';
};

const VAR_KEYS: KeyDef[] = [
  { label: 'x', insert: 'x', variant: 'var' },
  { label: 'y', insert: 'y', variant: 'var' },
  { label: 'z', insert: 'z', variant: 'var' },
  { label: 't', insert: 't', variant: 'var' },
  { label: 'u', insert: 'u', variant: 'var' },
  { label: 'v', insert: 'v', variant: 'var' },
  { label: 'π', insert: 'pi', title: 'Pi (π)', variant: 'var' },
  { label: 'e', insert: 'e', title: 'Euler number (e)', variant: 'var' },
  { label: 'a²', insert: '^2', title: 'Square', variant: 'op' },
  { label: 'aⁿ', insert: '^', title: 'Power', variant: 'op' },
  { label: '√', insert: 'sqrt()', cursorOffset: -1, title: 'Square root', variant: 'op' },
  { label: '|a|', insert: 'abs()', cursorOffset: -1, title: 'Absolute value', variant: 'op' },
];

const MAIN_GRID_ROWS: KeyDef[][] = [
  [
    { label: '7', insert: '7' },
    { label: '8', insert: '8' },
    { label: '9', insert: '9' },
    { label: '÷', insert: '/', variant: 'op' },
    { label: '(', insert: '(', variant: 'op' },
    { label: ')', insert: ')', variant: 'op' },
  ],
  [
    { label: '4', insert: '4' },
    { label: '5', insert: '5' },
    { label: '6', insert: '6' },
    { label: '×', insert: '*', variant: 'op' },
    { label: ',', insert: ', ', variant: 'op' },
    { label: ';', insert: '; ', variant: 'op' },
  ],
  [
    { label: '1', insert: '1' },
    { label: '2', insert: '2' },
    { label: '3', insert: '3' },
    { label: '−', insert: '-', variant: 'op' },
    { label: '<', insert: ' < ', variant: 'op' },
    { label: '>', insert: ' > ', variant: 'op' },
  ],
  [
    { label: '0', insert: '0' },
    { label: '.', insert: '.' },
    { label: '=', insert: ' = ', variant: 'accent' },
    { label: '+', insert: '+', variant: 'op' },
    { label: '≤', insert: ' <= ', variant: 'op' },
    { label: '≥', insert: ' >= ', variant: 'op' },
  ],
];

const TRIG_KEYS: KeyDef[] = [
  { label: 'sin', insert: 'sin()', cursorOffset: -1 },
  { label: 'cos', insert: 'cos()', cursorOffset: -1 },
  { label: 'tan', insert: 'tan()', cursorOffset: -1 },
  { label: 'sin⁻¹', insert: 'asin()', cursorOffset: -1 },
  { label: 'cos⁻¹', insert: 'acos()', cursorOffset: -1 },
  { label: 'tan⁻¹', insert: 'atan()', cursorOffset: -1 },
];

const FUNC_KEYS: KeyDef[] = [
  { label: 'ln', insert: 'ln()', cursorOffset: -1 },
  { label: 'log', insert: 'log()', cursorOffset: -1 },
  { label: 'exp', insert: 'exp()', cursorOffset: -1 },
  { label: '√', insert: 'sqrt()', cursorOffset: -1 },
  { label: '|x|', insert: 'abs()', cursorOffset: -1 },
  { label: 'floor', insert: 'floor()', cursorOffset: -1 },
  { label: 'ceil', insert: 'ceil()', cursorOffset: -1 },
  { label: 'round', insert: 'round()', cursorOffset: -1 },
];

const FORM_SNIPPETS: Array<{ label: string; insert: string; cursorOffset?: number; hint: string }> = [
  { label: 'a / b', insert: '()/()', cursorOffset: -4, hint: 'Fraction form' },
  { label: 'if(cond, a, b)', insert: 'if(x < 0, -x, x^2)', hint: 'Piecewise expression' },
  { label: 'x² + y² = r²', insert: 'x^2 + y^2 = 9', hint: 'Circle implicit' },
  { label: 'x² + y² + z² = r²', insert: 'x^2 + y^2 + z^2 = 9', hint: 'Sphere implicit' },
  { label: '(x, y)', insert: '(, )', cursorOffset: -3, hint: '2D coordinate pair' },
  { label: '(x, y, z)', insert: '(, , )', cursorOffset: -5, hint: '3D coordinate triple' },
  { label: 'x(t); y(t)', insert: 'cos(t); sin(t)', hint: '2D parametric form' },
  { label: 'sin(x)*cos(y)', insert: 'sin(x)*cos(y)', hint: '3D wave surface' },
];

type MathKeyboardProps = {
  mode: Mode;
  targetLabel: string;
  initialValue: string;
  selection: [number, number];
  maxLength: number;
  onConfirm: (value: string) => void;
  onClose: () => void;
  onLoadPreset: (preset: GraphPreset) => void;
};

export function MathKeyboard({
  mode, targetLabel, initialValue, selection, maxLength, onConfirm, onClose,
  onLoadPreset,
}: MathKeyboardProps) {
  const [tab, setTab] = useState<KeyboardTab>('math');
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const previewRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const field = previewRef.current;
    if (!field) return;
    field.value = initialValue;
    field.setSelectionRange(...selection);
  }, [initialValue, selection]);

  function onInsert(text: string, cursorOffset = 0) {
    const field = previewRef.current;
    if (!field) return;
    const { selectionStart: start, selectionEnd: end } = field;
    if (maxLength >= 0 && field.value.length - (end - start) + text.length > maxLength) return;
    field.setRangeText(text, start, end, 'end');
    const cursor = Math.max(start, start + text.length + cursorOffset);
    field.setSelectionRange(cursor, cursor);
    field.focus();
  }

  function onBackspace() {
    const field = previewRef.current;
    if (!field) return;
    if (field.selectionStart === field.selectionEnd) field.selectionStart = Math.max(0, field.selectionStart - 1);
    onInsert('');
  }

  function onMoveCursor(delta: number) {
    const field = previewRef.current;
    if (!field) return;
    const pos = Math.max(0, Math.min(field.value.length, field.selectionStart + delta));
    field.setSelectionRange(pos, pos);
    field.focus();
  }

  function onClear() {
    previewRef.current?.select();
    onInsert('');
  }

  const shellRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    if (!dragging) return;
    const onPointerMove = (e: PointerEvent) => {
      const ds = dragState.current;
      if (!ds) return;
      const shell = shellRef.current;
      const rect = shell?.getBoundingClientRect();
      const maxUp = rect ? -(window.innerHeight - rect.height - 16) : -400;
      const maxSide = rect ? Math.max(0, (window.innerWidth - rect.width) / 2 + 120) : 300;
      const nextX = Math.max(-maxSide, Math.min(maxSide, ds.origX + (e.clientX - ds.startX)));
      const nextY = Math.max(maxUp, Math.min(0, ds.origY + (e.clientY - ds.startY)));
      setOffset({ x: nextX, y: nextY });
    };
    const onPointerUp = () => {
      dragState.current = null;
      setDragging(false);
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [dragging]);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    dragState.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
    setDragging(true);
  };

  const presets2D = GRAPH_PRESETS.filter((p) => p.mode === '2D');
  const presets3D = GRAPH_PRESETS.filter((p) => p.mode === '3D');

  const keepFocus = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const isFloating = offset.x !== 0 || offset.y !== 0;

  return (
    <aside
      className="graph-math-keyboard is-open"
      aria-label="Math keyboard"
      onKeyDown={(event) => {
        if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      }}
    >
      <div
        ref={shellRef}
        className={`graph-mk-shell${dragging ? ' is-dragging' : ''}${isFloating ? ' is-floating' : ''}`}
        style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
      >
        <div
          className="graph-mk-header"
          onPointerDown={handleHeaderPointerDown}
          onDoubleClick={() => setOffset({ x: 0, y: 0 })}
          title="Drag to move keyboard (double-click to dock)"
        >
          <span className="graph-mk-grip" aria-hidden="true">
            <GripHorizontal size={15} />
          </span>
          <div className="graph-mk-tabs" role="tablist" aria-label="Keyboard sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'math'}
              onMouseDown={keepFocus}
              onClick={() => setTab('math')}
            >
              <Calculator size={14} aria-hidden="true" />
              <span>123</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'forms'}
              onMouseDown={keepFocus}
              onClick={() => setTab('forms')}
            >
              <FunctionSquare size={14} aria-hidden="true" />
              <span>f(x) &amp; Forms</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'presets'}
              onMouseDown={keepFocus}
              onClick={() => setTab('presets')}
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>2D &amp; 3D Presets</span>
            </button>
          </div>

          <div className="graph-mk-meta">
            <span className="graph-mk-mode-pill">{mode}</span>
            <button
              type="button"
              className="graph-mk-close"
              aria-label="Hide math keyboard"
              title="Hide keyboard"
              onMouseDown={keepFocus}
              onClick={onClose}
            >
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="graph-mk-preview">
          <label htmlFor="graph-equation-draft">{targetLabel}</label>
          <textarea
            id="graph-equation-draft"
            ref={previewRef}
            rows={1}
            spellCheck={false}
            maxLength={maxLength >= 0 ? maxLength : undefined}
          />
          <button type="button" className="worksheet-primary" onClick={() => onConfirm(previewRef.current!.value)}>OK</button>
        </div>

        <div className="graph-mk-body">
          {tab === 'math' && (
            <div className="graph-mk-math-layout">
              <div className="graph-mk-vars">
                {VAR_KEYS.map((k) => (
                  <button
                    key={k.label}
                    type="button"
                    className={`graph-mk-key is-${k.variant || 'default'}`}
                    title={k.title || k.insert}
                    onMouseDown={keepFocus}
                    onClick={() => onInsert(k.insert, k.cursorOffset)}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
              <div className="graph-mk-main-row">
                <div className="graph-mk-numpad">
                  {MAIN_GRID_ROWS.map((row, rIdx) => (
                    <div className="graph-mk-numpad-row" key={rIdx}>
                      {row.map((k) => (
                        <button
                          key={k.label}
                          type="button"
                          className={`graph-mk-key is-${k.variant || 'num'}`}
                          title={k.title || k.label}
                          onMouseDown={keepFocus}
                          onClick={() => onInsert(k.insert, k.cursorOffset)}
                        >
                          {k.label}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
                <div className="graph-mk-nav">
                  <button
                    type="button"
                    className="graph-mk-key is-op"
                    title="Move cursor left"
                    aria-label="Move cursor left"
                    onMouseDown={keepFocus}
                    onClick={() => onMoveCursor(-1)}
                  >
                    <ArrowLeft size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="graph-mk-key is-op"
                    title="Move cursor right"
                    aria-label="Move cursor right"
                    onMouseDown={keepFocus}
                    onClick={() => onMoveCursor(1)}
                  >
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="graph-mk-key is-danger"
                    title="Backspace"
                    aria-label="Backspace"
                    onMouseDown={keepFocus}
                    onClick={onBackspace}
                  >
                    <Delete size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="graph-mk-key is-danger"
                    title="Clear input"
                    aria-label="Clear input"
                    onMouseDown={keepFocus}
                    onClick={onClear}
                  >
                    <X size={14} aria-hidden="true" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'forms' && (
            <div className="graph-mk-forms-layout">
              <div className="graph-mk-group">
                <span className="graph-mk-group-label">Trigonometry</span>
                <div className="graph-mk-chip-grid">
                  {TRIG_KEYS.map((k) => (
                    <button
                      key={k.label}
                      type="button"
                      className="graph-mk-key is-var"
                      onMouseDown={keepFocus}
                      onClick={() => onInsert(k.insert, k.cursorOffset)}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="graph-mk-group">
                <span className="graph-mk-group-label">Functions</span>
                <div className="graph-mk-chip-grid">
                  {FUNC_KEYS.map((k) => (
                    <button
                      key={k.label}
                      type="button"
                      className="graph-mk-key is-op"
                      onMouseDown={keepFocus}
                      onClick={() => onInsert(k.insert, k.cursorOffset)}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="graph-mk-group is-wide">
                <span className="graph-mk-group-label">Forms &amp; Templates</span>
                <div className="graph-mk-forms-grid">
                  {FORM_SNIPPETS.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      className="graph-mk-form-btn"
                      title={s.hint}
                      onMouseDown={keepFocus}
                      onClick={() => onInsert(s.insert, s.cursorOffset)}
                    >
                      <code>{s.label}</code>
                      <small>{s.hint}</small>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'presets' && (
            <div className="graph-mk-presets-layout">
              <div className="graph-mk-preset-col">
                <div className="graph-mk-preset-head">
                  <span className="graph-mk-badge">2D</span>
                  <span>Pre-defined 2D Graphs</span>
                </div>
                <div className="graph-mk-preset-grid">
                  {presets2D.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="graph-mk-preset-card"
                      onMouseDown={keepFocus}
                      onClick={() => onLoadPreset(preset)}
                    >
                      <strong>{preset.title}</strong>
                      <small>{preset.subtitle}</small>
                    </button>
                  ))}
                </div>
              </div>
              <div className="graph-mk-preset-col">
                <div className="graph-mk-preset-head">
                  <span className="graph-mk-badge is-3d">3D</span>
                  <span>Pre-defined 3D Graphs</span>
                </div>
                <div className="graph-mk-preset-grid">
                  {presets3D.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="graph-mk-preset-card"
                      onMouseDown={keepFocus}
                      onClick={() => onLoadPreset(preset)}
                    >
                      <strong>{preset.title}</strong>
                      <small>{preset.subtitle}</small>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
