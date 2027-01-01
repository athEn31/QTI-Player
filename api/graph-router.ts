import { compile } from '../src/utils/graphMath.js';

export interface GraphIntent {
  mode: '2D' | '3D';
  primaryKind: string;
  hint: string;
  confident: boolean;
}

export interface GraphPlan {
  mode: '2D' | '3D';
  kinds: string[];
  domainHint: string;
  strategy: string;
}

const VALID_2D_KINDS = new Set([
  'Function',
  'Implicit',
  'Polar',
  'Parametric',
  'Data',
  'Point',
  'Line',
  'Segment',
  'Vector',
  'Circle',
  'Polygon',
]);

const VALID_3D_KINDS = new Set([
  'Surface',
  'Implicit',
  'Parametric',
  'Data',
  'Point',
  'Vector',
  'Line',
  'Segment',
  'Plane',
  'Sphere',
]);

const KIND_RULES: Record<string, string> = {
  Function: 'Function (2D): y = f(x) using variable x, optional domain "xMin, xMax".',
  Surface: 'Surface (3D): z = f(x, y) using variables x, y and 4-number domain "xMin, xMax, yMin, yMax".',
  Implicit:
    'Implicit: equation "lhs = rhs" in x, y (2D) or x, y, z (3D). In 3D use 6-number domain "xMin, xMax, yMin, yMax, zMin, zMax".',
  Polar: 'Polar (2D): r(t) using variable t (NOT theta) and domain "0, 2*pi".',
  Parametric:
    'Parametric: "x(t); y(t)" (2D) or "x(t); y(t); z(t)" (3D curve, domain "tMin, tMax") or "x(u,v); y(u,v); z(u,v)" (3D surface, 4-number domain "uMin, uMax, vMin, vMax").',
  Data: 'Data: semicolon-separated points "x1, y1; x2, y2" (2D) or "x1, y1, z1; x2, y2, z2" (3D).',
  Point: 'Point: "x, y" (2D) or "x, y, z" (3D).',
  Line: 'Line: two points "x1, y1; x2, y2" (2D) or "x1, y1, z1; x2, y2, z2" (3D).',
  Segment: 'Segment: two endpoints "x1, y1; x2, y2" (2D) or "x1, y1, z1; x2, y2, z2" (3D).',
  Vector: 'Vector: start and end "x1, y1; x2, y2" (2D) or "x1, y1, z1; x2, y2, z2" (3D).',
  Circle: 'Circle (2D): "cx, cy, radius".',
  Polygon: 'Polygon (2D): 3+ vertices "x1, y1; x2, y2; x3, y3".',
  Plane: 'Plane (3D): 4 numbers "A, B, C, D" for Ax + By + Cz = D.',
  Sphere: 'Sphere (3D): 4 numbers "cx, cy, cz, radius".',
};

const planCache = new Map<string, GraphPlan>();

export function getCachedGraphPlan(currentMode: '2D' | '3D', instruction: string): GraphPlan | undefined {
  return planCache.get(`${currentMode}:${instruction.trim().toLowerCase()}`);
}

export function setCachedGraphPlan(currentMode: '2D' | '3D', instruction: string, plan: GraphPlan) {
  if (planCache.size >= 500) {
    const firstKey = planCache.keys().next().value;
    if (firstKey !== undefined) planCache.delete(firstKey);
  }
  planCache.set(`${currentMode}:${instruction.trim().toLowerCase()}`, plan);
}

/**
 * Deterministically classify obvious single-intent requests (0 ms fast path).
 * Returns `confident: false` for multi-object, geometric, or ambiguous prompts so Stage-1 LLM plans them.
 */
export function classifyGraphIntent(instruction: string, currentMode: '2D' | '3D'): GraphIntent {
  const q = instruction.toLowerCase();

  // Multi-object / intersection / tangent / comparison prompts benefit from Stage-1 LLM planning
  const looksComplex =
    /\b(intersect|cut\s+by|tangent\s+plane|compare|taylor|together|with\s+its|and\s+a\s+plane|phase\s+portrait)\b/.test(q);

  if (!looksComplex && /\b(data|scatter|table|csv|plot\s+points)\b/.test(q)) {
    const is3d = /\b(3d|z\b|triple)\b/.test(q) || (currentMode === '3D' && !/\b2d\b/.test(q));
    return {
      mode: is3d ? '3D' : '2D',
      primaryKind: 'Data',
      confident: true,
      hint: is3d
        ? 'Use mode "3D" and kind "Data" with semicolon-separated (x, y, z) triples in "formula", e.g. "0, 0, 1; 1, 2, 2".'
        : 'Use mode "2D" and kind "Data" with semicolon-separated (x, y) pairs in "formula", e.g. "1, 2; 2, 4; 3, 5".',
    };
  }

  if (/\b(orbital|wavefunction|psi|[1-5][spdf][xyz0-9-]*)\b/.test(q)) {
    return {
      mode: '3D',
      primaryKind: 'Implicit',
      confident: true,
      hint:
        'Use mode "3D" and kind "Implicit" with equations in x, y, z (expand r as sqrt(x^2+y^2+z^2)). ' +
        'For nested orbitals (2s, 3s, 4s, 3p), output one Implicit object per shell/phase and set "opacity": 45 on outer shells so inner shells remain visible. ' +
        'Use domain "-8, 8, -8, 8, -8, 8" for n=2, "-12, 12, -12, 12, -12, 12" for n=3, or "-16, 16, -16, 16, -16, 16" for n=4. ' +
        'Hydrogen forms (no tiny prefactors): 1s: exp(-r)=0.3; 2s: (2-r)*exp(-r/2)=±0.15; 2p: {x|y|z}*exp(-r/2)=±0.15; ' +
        '3s: (27-18*r+2*r^2)*exp(-r/3)=±2; 3dz2: (2*z^2-x^2-y^2)*exp(-r/3)=±0.5; 3dx2-y2: (x^2-y^2)*exp(-r/3)=±0.4; 3dxy/xz/yz: {x*y|x*z|y*z}*exp(-r/3)=±0.3; ' +
        '4s: (24-18*r+3*r^2-(r^3)/8)*exp(-r/4)=±2.',
    };
  }

  if (!looksComplex && /\b(helix|trefoil|knot|3d\s+curve|space\s+curve)\b/.test(q)) {
    return {
      mode: '3D',
      primaryKind: 'Parametric',
      confident: true,
      hint: 'Use mode "3D" and kind "Parametric" with 3 semicolon-separated expressions in t: "x(t); y(t); z(t)", domain e.g. "-2*pi, 2*pi".',
    };
  }

  if (!looksComplex && /\b(polar|rose|cardioid|limacon|lemniscate|r\s*=|theta)\b/.test(q)) {
    return {
      mode: '2D',
      primaryKind: 'Polar',
      confident: true,
      hint: 'Use mode "2D" and kind "Polar" with r(t) using variable t (not theta) and domain "0, 2*pi".',
    };
  }

  if (!looksComplex && /\b(parametric|lissajous|cycloid|x\(t\))\b/.test(q)) {
    return {
      mode: '2D',
      primaryKind: 'Parametric',
      confident: true,
      hint: 'Use mode "2D" and kind "Parametric" with "x(t); y(t)" in variable t and domain "0, 2*pi".',
    };
  }

  return {
    mode: currentMode,
    primaryKind: currentMode === '3D' ? 'Surface' : 'Function',
    confident: false,
    hint:
      currentMode === '3D'
        ? 'Use mode "3D" (Surface, Implicit, Parametric, Data, Point, Vector, Line, Segment, Plane, or Sphere).'
        : 'Use mode "2D" (Function, Implicit, Polar, Parametric, Data, Point, Line, Segment, Circle, or Polygon).',
  };
}

export const PLANNER_SYSTEM_PROMPT =
  'You are a mathematical scene planner for QTI Elite Graph Studio. ' +
  'Given a user request, choose the best coordinate mode and object types. ' +
  'Available 2D kinds: Function, Implicit, Polar, Parametric, Data, Point, Line, Segment, Vector, Circle, Polygon. ' +
  'Available 3D kinds: Surface, Implicit, Parametric, Data, Point, Vector, Line, Segment, Plane, Sphere. ' +
  'Return ONLY a compact JSON object: {"mode":"2D"|"3D","kinds":["..."],"domainHint":"...","strategy":"short mathematical plan with exact equation form(s)"}. ' +
  'No markdown or extra text.';

export function parseGraphPlan(rawText: string): GraphPlan | null {
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = (fenced ? fenced[1] : trimmed).trim();
  if (!candidate.startsWith('{')) return null;

  try {
    const parsed = JSON.parse(candidate) as {
      mode?: unknown;
      kinds?: unknown;
      domainHint?: unknown;
      strategy?: unknown;
    };
    const mode: '2D' | '3D' = parsed.mode === '3D' ? '3D' : parsed.mode === '2D' ? '2D' : '2D';
    const validSet = mode === '3D' ? VALID_3D_KINDS : VALID_2D_KINDS;
    const rawKinds = Array.isArray(parsed.kinds) ? parsed.kinds.map(String) : [];
    const kinds = [...new Set(rawKinds.filter((k) => validSet.has(k)))];
    if (kinds.length === 0) return null;

    return {
      mode,
      kinds,
      domainHint: typeof parsed.domainHint === 'string' ? parsed.domainHint.trim() : '',
      strategy: typeof parsed.strategy === 'string' ? parsed.strategy.trim() : '',
    };
  } catch {
    return null;
  }
}

export function buildFocusedGraphPrompt(plan: GraphPlan): string {
  const rulesText = plan.kinds
    .map((k) => KIND_RULES[k])
    .filter(Boolean)
    .join(' ');
  const domainPart = plan.domainHint ? `Suggested domain: "${plan.domainHint}". ` : '';
  const strategyPart = plan.strategy ? `Plan: ${plan.strategy}. ` : '';

  return (
    'You are an expert 2D & 3D math graph editor for QTI Elite Graph Studio. ' +
    'Return ONLY a compact JSON object: ' +
    `{"mode":"${plan.mode}","append":false,"objects":[{"kind":"...","name":"...","formula":"...","domain":"...","color":"#2860ce","opacity":90}]}. ` +
    `ALLOWED KINDS & SYNTAX: ${rulesText} ` +
    strategyPart +
    domainPart +
    'STRICT RULES: ' +
    '(1) Every "formula" MUST be valid math using ONLY x, y, z, t, numbers, + - * / ^, and functions (sin, cos, tan, asin, acos, atan, exp, sqrt, abs, ln, log) — NEVER write English words in "formula". ' +
    '(2) Always replace BOTH "name" AND "formula" (and "domain") to match the requested plot. ' +
    '(3) Set "append":true only if the user asks to add to existing objects; otherwise "append":false. ' +
    'Return ONLY valid JSON with no markdown or extra text.'
  );
}

export function buildGraphSystemPrompt(intent: GraphIntent): string {
  return (
    'You are an expert 2D & 3D math graph editor for QTI Elite Graph Studio. ' +
    'Read the user instruction and current project JSON, and return ONLY a compact JSON object: ' +
    '{"mode":"2D"|"3D","append":false,"objects":[{"kind":"...","name":"...","formula":"...","domain":"...","color":"#2860ce","opacity":90}]}. ' +
    `ROUTING GUIDANCE: ${intent.hint} ` +
    'STRICT RULES: ' +
    '(1) Every "formula" MUST be valid math using ONLY x, y, z, t, numbers, + - * / ^, and functions (sin, cos, tan, asin, acos, atan, exp, sqrt, abs, ln, log) — NEVER write English labels or words in "formula". ' +
    '(2) Always replace BOTH "name" AND "formula" (and "domain") to match the requested plot — never keep an old formula from the input project when asked for a new plot. ' +
    '(3) Set "append":true only if the user asks to add to existing objects; otherwise "append":false. ' +
    'Return ONLY valid JSON with no markdown or extra text.'
  );
}

/**
 * Verify all formulas in the AI-generated graph JSON compile cleanly with Graph Studio's math engine
 * before returning to the frontend. Returns an error string if invalid, or null if valid.
 */
export function validateGraphProjectJson(jsonStr: string): string | null {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonStr) as Record<string, unknown>;
  } catch {
    return 'Invalid JSON';
  }

  const mode = parsed.mode === '3D' ? '3D' : '2D';
  const scene = parsed[mode] as { objects?: Array<Record<string, unknown>>; sliders?: Record<string, { value?: number }> } | undefined;
  const objects = Array.isArray(scene?.objects) ? scene.objects : [];
  if (objects.length === 0) return 'No objects in target scene';

  const constants: Record<string, number> = { a: 1, b: 1, c: 1, d: 1 };
  if (scene?.sliders && typeof scene.sliders === 'object') {
    for (const [k, s] of Object.entries(scene.sliders)) {
      if (s && typeof s.value === 'number') constants[k] = s.value;
    }
  }

  for (const obj of objects) {
    const kind = String(obj.kind || '');
    const formula = String(obj.formula || '').trim();
    if (!formula && !['Label', 'Region', 'Construction', 'Midpoint', 'Intersection'].includes(kind)) {
      return `Empty formula for ${kind}`;
    }

    try {
      if (kind === 'Function') {
        compile(formula.replace(/^\s*(?:y|[a-zA-Z]\w*\s*\(\s*x\s*\))\s*=/, ''), constants, 'x');
      } else if (kind === 'Polar') {
        compile(formula.replace(/^\s*r\s*=/, ''), constants, 't');
      } else if (kind === 'Surface') {
        compile(formula.replace(/^\s*(?:z|[a-zA-Z]\w*\s*\(\s*x\s*,\s*y\s*\))\s*=/, ''), constants, 'xy');
      } else if (kind === 'Parametric') {
        const parts = formula.split(';').map((s) => s.trim().replace(/^\s*[xyz]\s*=/i, '')).filter(Boolean);
        if (parts.length !== (mode === '3D' ? 3 : 2)) return 'Parametric dimension mismatch';
        const isUV = mode === '3D' && (/\b[uv]\b/.test(formula) || String(obj.domain || '').split(/[,;]/).filter((s) => s.trim()).length === 4);
        for (const p of parts) compile(p, constants, isUV ? 'uv' : 't');
      } else if (kind === 'Implicit') {
        const sides = formula.split('=');
        if (sides.length > 2) return 'Too many = signs';
        const expr = sides.length === 2 ? `(${sides[0]})-(${sides[1]})` : formula;
        compile(expr, constants, mode === '3D' ? 'xyz' : 'xy');
      }
    } catch (err) {
      return err instanceof Error ? err.message : 'Formula compilation error';
    }
  }

  return null;
}
