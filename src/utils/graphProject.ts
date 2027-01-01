export type Mode = '2D' | '3D';
export const templates = {
  Label: ['', 'Label text'],
  Polar: ['4*cos(3*t)', 't min, t max (radians)'],
  Parametric: ['4*cos(t); 2*sin(t)', 't min, t max'],
  Implicit: ['x^2 + y^2 = 9', 'Equation in x and y (or x, y, z in 3D)'],
  Data: ['1, 2; 2, 4; 3, 5; 4, 8', 'Data points (x, y; ...)'],
  Function: ['a * sin(x)', 'x min, x max (optional)'],
  Surface: ['a * sin(x) * cos(y)', 'x min, x max, y min, y max'],
  Point: ['2, 1', 'Coordinates'],
  'Dependent Point': ['a, f(a)', 'Dependent coordinates (e.g. a, f(a))'],
  Midpoint: ['', 'Midpoint of a segment or two points'],
  Intersection: ['', 'Intersection of two objects'],
  Region: ['', 'Bounded region'],
  Construction: ['', 'Geometry construction'],
  Line: ['0, 0; 2, 1', 'Two points (x1, y1; x2, y2)'],
  Ray: ['0, 0; 2, 1', 'Start and direction point'],
  Segment: ['-2, 1; 2, 3', 'Two points (x1, y1; x2, y2)'],
  Vector: ['0, 0; 3, 2', 'Start and end (x1, y1; x2, y2)'],
  Circle: ['0, 0, 2', 'Center x, y, radius'],
  Polygon: ['-2, -1; 2, -1; 0, 3', 'Vertices (x1, y1; x2, y2; ...)'],
  Plane: ['1, 1, 2, 3', 'A, B, C, D for Ax + By + Cz = D'],
  Sphere: ['0, 0, 0, 2', 'Center x, y, z, radius'],
};
export type Kind = keyof typeof templates;
export function kinds(mode: Mode): Kind[] {
  return mode === '2D'
    ? [
        'Function',
        'Label',
        'Polar',
        'Parametric',
        'Implicit',
        'Data',
        'Point',
        'Dependent Point',
        'Midpoint',
        'Intersection',
        'Region',
        'Construction',
        'Line',
        'Ray',
        'Segment',
        'Vector',
        'Circle',
        'Polygon',
      ]
    : [
        'Surface',
        'Implicit',
        'Data',
        'Label',
        'Parametric',
        'Point',
        'Dependent Point',
        'Vector',
        'Line',
        'Segment',
        'Plane',
        'Sphere',
      ];
}
export const palette = ['#2860ce', '#d14856', '#078572', '#8646bd', '#bc6408', '#183252'];
export function createObject(kind: Kind, mode: Mode, index: number) {
  let formula = templates[kind][0];
  if (mode === '3D') {
    if (kind === 'Implicit') formula = 'x^2 + y^2 + z^2 = 9';
    if (kind === 'Data') formula = '0, 0, 1; 1, 2, 2; 2, 1, 3; 3, 3, 2';
    if (kind === 'Parametric') formula = '3*cos(t); 3*sin(t); t/2';
    if (kind === 'Point') formula = '2, 1, 2';
    if (kind === 'Dependent Point') formula = 'a, b, f(a, b)';
    if (['Vector', 'Line', 'Segment'].includes(kind)) formula = '0, 0, 0; 2, 1, 3';
  }
  return {
    id: String(crypto.randomUUID()),
    kind,
    formula,
    domain:
      kind === 'Polar'
        ? '0, 2*pi'
        : kind === 'Parametric'
          ? '-pi, pi'
          : kind === 'Surface'
            ? '-4, 4, -4, 4'
            : mode === '3D' && kind === 'Implicit'
              ? '-4, 4, -4, 4, -4, 4'
              : '',
    name: kind + ' ' + (index + 1),
    color: palette[index % palette.length],
    width: 3,
    opacity: 90,
    dash: false,
    visible: true,
    locked: false,
    label: kind === 'Label',
    ...objectStyle,
  };
}
export type GraphObject = ReturnType<typeof createObject>;
export const objectStyle = {
  marker: 'Dot',
  fill: 15,
  labelSize: 18,
  labelText: '',
  labelMode: 'Text',
  labelColor: '',
  labelFlags: 1,
  labelRuns: [] as { end: number; flags: number; color: string }[],
  labelShadow: false,
  placed: false,
  labelX: 0,
  labelY: 0,
  mesh: 'Shaded',
  resolution: 28,
  lighting: true,
  translucent: false,
  sliceAxis: 'None',
  contourPalette: 'Rainbow',
  contourLineContrast: 70,
  coordinates: false,
  group: '',
};
export const appearance = {
  background: '#ffffff',
  gridColor: '#dce5ef',
  axisColor: '#32485f',
  title: '',
  xLabel: 'x',
  yLabel: 'y',
  zLabel: 'z',
  numbers: true,
  names: true,
  spacing: 0,
  polar: false,
  snap: false,
  snapGeometry: false,
  tickSize: 12,
  coloredAxes: true,
  xStep: 0,
  yStep: 0,
  xEvery: 0,
  yEvery: 0,
  xMarks: true,
  yMarks: true,
  xNumbers: true,
  yNumbers: true,
  xArrows: 'None',
  yArrows: 'None',
  tickLength: 6,
  grid3d: 'Plane',
};
export const ranges = { heightSpan: 0, equalUnits: true };
export const view = {
  ...ranges,
  ...appearance,
  x: 0,
  y: 0,
  span: 28,
  yaw: 0.65,
  pitch: 0.52,
  axes: true,
  grid: true,
};
export const slider = { value: 2, min: -4, max: 4, step: 0.1 };
function scene(mode: Mode) {
  return {
    view: { ...view },
    objects: [createObject(mode === '2D' ? 'Function' : 'Surface', mode, 0)],
    sliders: { a: { ...slider } } as Record<string, typeof slider>,
  };
}
export type Scene = ReturnType<typeof scene>;
export function initialProject() {
  return { version: 1, mode: '2D' as Mode, '2D': scene('2D'), '3D': scene('3D') };
}
export type Project = ReturnType<typeof initialProject>;
export const storageKey = 'qti.graphStudio.v1';
export const objectLimit = 100;

function fields(value: object, sample: object) {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== Object.keys(sample).length)
    return false;
  return Object.entries(sample).every(([key, example]) => {
    const v = (value as Record<string, unknown>)[key];
    if (key === 'labelRuns')
      return (
        Array.isArray(v) &&
        v.length <= 256 &&
        v.every(
          (run, i) =>
            run &&
            Number.isInteger(run.end) &&
            run.end > (i ? v[i - 1].end : 0) &&
            run.end <= 256 &&
            Number.isInteger(run.flags) &&
            run.flags >= 0 &&
            run.flags <= 15 &&
            typeof run.color === 'string' &&
            (!run.color || /^#[a-f0-9]{6}$/i.test(run.color)),
        )
      );
    return (
      typeof v === typeof example &&
      (typeof v !== 'number' || Number.isFinite(v)) &&
      (typeof v !== 'string' ||
        v.length <= (key === 'formula' && ['Construction', 'Region'].includes((value as Partial<GraphObject>).kind ?? '')
          ? 4096 : key === 'labelText' ? 2048 : 256))
    );
  });
}
export function readProject(text: string): Project {
  const p: Project = JSON.parse(text);
  const invalid = Error('Choose a valid Graph Studio v1 project.');
  if (p.version !== 1 || !['2D', '3D'].includes(p.mode)) throw invalid;
  for (const mode of ['2D', '3D'] as const) {
    // Earlier v1 files omitted appearance options.
    p[mode].view = { ...ranges, ...appearance, ...p[mode].view };
    const { view: v, objects, sliders } = p[mode];
    if (
      !fields(v, view) ||
      ![v.background, v.gridColor, v.axisColor].every((c) => /^#[a-f0-9]{6}$/i.test(c)) ||
      (v.heightSpan !== 0 && (v.heightSpan < 0.1 || v.heightSpan > 10000)) ||
      [v.xStep, v.yStep].some((n) => n < 0 || n > 10000) ||
      [v.xEvery, v.yEvery].some((n) => !Number.isInteger(n) || n < 0 || n > 10000) ||
      [v.xArrows, v.yArrows].some((s) => !['None', 'Both', 'Positive', 'Negative'].includes(s)) ||
      !['Plane', 'Box'].includes(v.grid3d) ||
      v.tickLength < 2 ||
      v.tickLength > 24 ||
      v.spacing < 0 ||
      v.spacing > 10000 ||
      v.tickSize < 10 ||
      v.tickSize > 24 ||
      v.span < 0.1 ||
      v.span > 10000 ||
      Math.abs(v.x) > 1e6 ||
      Math.abs(v.y) > 1e6 ||
      !Array.isArray(objects) ||
      objects.length > objectLimit ||
      new Set(objects.map((o) => o.id)).size !== objects.length ||
      typeof sliders !== 'object' ||
      Array.isArray(sliders)
    )
      throw invalid;
    for (const o of objects) {
      const old = { ...o };
      Object.assign(o, objectStyle, old);
      if (
        !fields(o, createObject('Point', mode, 0)) ||
        !kinds(mode).includes(o.kind) ||
        !['Dot', 'Ring', 'Square', 'Diamond', 'Cross'].includes(o.marker) ||
        !['Shaded', 'Wireframe', 'Solid', 'Contour'].includes(o.mesh) ||
        !['Rainbow', 'Viridis', 'Plasma', 'Ocean', 'Fire', 'Monochrome'].includes(o.contourPalette) ||
        o.contourLineContrast < 0 ||
        o.contourLineContrast > 100 ||
        ![12, 20, 28, 40].includes(o.resolution) ||
        o.fill < 0 ||
        o.fill > 100 ||
        !['Text', 'LaTeX', 'MathML'].includes(o.labelMode) ||
        (o.labelMode === 'Text' && o.labelText.length > 256) ||
        (o.labelColor !== '' && !/^#[a-f0-9]{6}$/i.test(o.labelColor)) ||
        !Number.isInteger(o.labelFlags) ||
        o.labelFlags < 0 ||
        o.labelFlags > 15 ||
        o.labelSize < 10 ||
        o.labelSize > 36 ||
        !/^#[a-f0-9]{6}$/i.test(o.color) ||
        o.width < 1 ||
        o.width > 8 ||
        o.opacity < 0 ||
        o.opacity > 100
      )
        throw invalid;
    }
    for (const [k, s] of Object.entries(sliders)) {
      if (
        !/^[abcd]$/.test(k) ||
        !fields(s, slider) ||
        s.min >= s.max ||
        s.step <= 0 ||
        s.value < s.min ||
        s.value > s.max ||
        !Number.isFinite(s.max - s.min)
      )
        throw invalid;
    }
  }
  return p;
}

function pickKeys<T extends Record<string, unknown>>(template: T, source: unknown): T {
  const out = { ...template };
  if (source && typeof source === 'object') {
    const src = source as Record<string, unknown>;
    for (const key of Object.keys(template)) {
      if (src[key] !== undefined && typeof src[key] === typeof template[key]) {
        (out as Record<string, unknown>)[key] = src[key];
      }
    }
  }
  return out;
}

const RESERVED_SLIDER_NAMES = new Set([
  'x', 'y', 'z', 't', 'pi', 'e', 'if',
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan',
  'sqrt', 'abs', 'exp', 'ln', 'log', 'floor', 'ceil', 'round',
]);

export function isValidSliderName(name: string): boolean {
  return /^[a-zA-Z]\w{0,15}$/.test(name) && !RESERVED_SLIDER_NAMES.has(name);
}

export function normalizeProjectJson(rawText: string, fallback: Project): string {
  const raw = JSON.parse(rawText) as Record<string, unknown>;
  const mode: Mode = raw?.mode === '3D' ? '3D' : raw?.mode === '2D' ? '2D' : fallback.mode;
  const result: Record<string, unknown> = { version: 1, mode };

  for (const m of ['2D', '3D'] as const) {
    const fbScene = fallback[m];
    const srcScene =
      raw?.[m] && typeof raw[m] === 'object' ? (raw[m] as Record<string, unknown>) : (fbScene as unknown as Record<string, unknown>);
    const normalizedView = pickKeys(view, { ...fbScene.view, ...(srcScene.view as object | undefined) });
    const rawObjects = Array.isArray(srcScene.objects) ? srcScene.objects : fbScene.objects;
    const seenIds = new Set<string>();
    const normalizedObjects = rawObjects.slice(0, objectLimit).map((item, idx) => {
      const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      const validKind = kinds(m).includes(obj.kind as Kind) ? (obj.kind as Kind) : m === '2D' ? 'Function' : 'Surface';
      const base = createObject(validKind, m, idx);
      const picked = pickKeys(base, obj);
      if (!picked.id || seenIds.has(picked.id)) {
        picked.id = crypto.randomUUID();
      }
      seenIds.add(picked.id);
      if (!/^#[a-f0-9]{6}$/i.test(picked.color)) picked.color = base.color;
      if (picked.labelColor !== '' && !/^#[a-f0-9]{6}$/i.test(picked.labelColor)) picked.labelColor = '';
      if (!['Dot', 'Ring', 'Square', 'Diamond', 'Cross'].includes(picked.marker)) picked.marker = base.marker;
      if (!['Shaded', 'Wireframe', 'Solid', 'Contour'].includes(picked.mesh)) picked.mesh = base.mesh;
      if (!['None', 'x', 'y', 'z'].includes(picked.sliceAxis)) picked.sliceAxis = base.sliceAxis;
      if (![12, 20, 28, 40, 56, 72, 96, 128, 160, 200].includes(picked.resolution)) picked.resolution = base.resolution;
      if (!['Text', 'LaTeX', 'MathML'].includes(picked.labelMode)) picked.labelMode = base.labelMode;
      picked.label = picked.kind === 'Label';
      return picked;
    });

    const rawSliders =
      srcScene.sliders && typeof srcScene.sliders === 'object' && !Array.isArray(srcScene.sliders)
        ? (srcScene.sliders as Record<string, unknown>)
        : fbScene.sliders;
    const normalizedSliders: Record<string, typeof slider> = {};
    for (const [k, s] of Object.entries(rawSliders)) {
      if (isValidSliderName(k)) {
        normalizedSliders[k] = pickKeys(slider, s);
      }
    }

    result[m] = {
      view: normalizedView,
      objects: normalizedObjects,
      sliders: normalizedSliders,
    };
  }

  return JSON.stringify(result);
}
