import { curve } from './graphCurves.ts';
import {
  computeIntersections,
  resolveLinearCoords,
  type CustomFns,
  type Pt,
} from './graphIntersections.ts';
import { compile } from './graphMath.ts';
import { createObject, type GraphObject } from './graphProject.ts';

export function createVirtualAxis(axis: 'x' | 'y'): GraphObject {
  const base = createObject('Line', '2D', 0);
  return {
    ...base,
    id: (axis === 'x' ? '__axis_x__' : '__axis_y__') as GraphObject['id'],
    formula: axis === 'x' ? '0, 0; 1, 0' : '0, 0; 0, 1',
  };
}

export type ClipShape =
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'polygon'; pts: Pt[] }
  | { kind: 'path'; ringsWorld: Pt[][] };

export interface SolvedRegion {
  /** Closed SVG path data in world coordinates (must be projected when rendering, or pre-projected rings). */
  ringsWorld: Pt[][];
  /** Native geometric clip shapes for exact SVG clipPath Boolean intersection (e.g. Circle ∩ Ellipse). */
  clipShapes?: ClipShape[];
  /** Native geometric shapes to subtract (Boolean difference, e.g. Ellipse \ Circle) via SVG mask. */
  excludeShapes?: ClipShape[];
  /** Bitmask of quadrants touched by the unclipped region: 1=Q1, 2=Q2, 4=Q3, 8=Q4. */
  quadrants?: number;
  area: number;
  exact: boolean;
  centroidWorld: Pt;
  parentIds: string[];
  status: 'ok' | 'unbounded' | 'undefined';
  message?: string;
}

function inQuadrantMask(x: number, y: number, mask: number): boolean {
  if (!mask || mask === 15) return true;
  if (x >= 0 && y >= 0 && (mask & 1)) return true;
  if (x <= 0 && y >= 0 && (mask & 2)) return true;
  if (x <= 0 && y <= 0 && (mask & 4)) return true;
  if (x >= 0 && y <= 0 && (mask & 8)) return true;
  return false;
}

function quadrantMaskForPt(x: number, y: number): number {
  let m = 0;
  if (x > 1e-6 && y > 1e-6) m |= 1;
  if (x < -1e-6 && y > 1e-6) m |= 2;
  if (x < -1e-6 && y < -1e-6) m |= 4;
  if (x > 1e-6 && y < -1e-6) m |= 8;
  return m;
}

const EPS = 1e-9;

function isXExplicit(obj: GraphObject): boolean {
  return obj.kind === 'Function' || obj.kind === 'Line' || obj.kind === 'Segment';
}

function evalXExplicit(
  obj: GraphObject,
  objects: GraphObject[],
  constants: Record<string, number>,
  customFns: CustomFns,
  xMin: number,
  xMax: number,
): ((x: number) => number) | null {
  try {
    if (obj.kind === 'Function') {
      const f = compile(
        obj.formula.replace(/^\s*(?:y|[a-zA-Z]\w*\s*\(\s*x\s*\))\s*=/, ''),
        constants,
        'x',
        customFns,
      );
      let lo = -Infinity;
      let hi = Infinity;
      if (obj.domain.trim()) {
        const b = obj.domain
          .replace(/;\s*$/, '')
          .split(/[,;]/)
          .map((t) => compile(t, constants, '', customFns)(0, 0));
        if (b.length === 2 && b[0] < b[1]) {
          lo = b[0];
          hi = b[1];
        }
      }
      return (x: number) => (x < lo - EPS || x > hi + EPS ? NaN : f(x, 0));
    }
    if (obj.kind === 'Line' || obj.kind === 'Segment') {
      const c = resolveLinearCoords(obj, objects, constants, customFns, xMin, xMax);
      if (!c || c.length !== 4) return null;
      const [x1, y1, x2, y2] = c;
      const dx = x2 - x1;
      if (Math.abs(dx) < 1e-8) return null; // vertical line cannot be y = f(x)
      const slope = (y2 - y1) / dx;
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      return (x: number) => {
        if (obj.kind === 'Segment' && (x < minX - 1e-6 || x > maxX + 1e-6)) return NaN;
        return y1 + slope * (x - x1);
      };
    }
  } catch {
    return null;
  }
  return null;
}

function simpsonArea(fn: (x: number) => number, a: number, b: number, steps = 256): number | null {
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (b - a) / n;
  let sum = 0;
  let prevY = fn(a);
  if (!Number.isFinite(prevY)) return null;
  sum += Math.abs(prevY);
  const maxJump = Math.max(100, Math.abs(b - a) * 200);
  for (let i = 1; i < n; i++) {
    const x = a + i * h;
    const y = fn(x);
    if (!Number.isFinite(y) || Math.abs(y - prevY) > maxJump) return null;
    prevY = y;
    sum += (i % 2 === 0 ? 2 : 4) * Math.abs(y);
  }
  const endY = fn(b);
  if (!Number.isFinite(endY) || Math.abs(endY - prevY) > maxJump) return null;
  sum += Math.abs(endY);
  return (sum * h) / 3;
}

/**
 * Exact 1D solver for a region bounded by two x-explicit functions/lines/segments
 * containing the seed point (wx, wy).
 */
function solveTwoXExplicit(
  objA: GraphObject,
  objB: GraphObject,
  seed: Pt,
  objects: GraphObject[],
  constants: Record<string, number>,
  customFns: CustomFns,
  xMin: number,
  xMax: number,
): SolvedRegion | null {
  const fA = evalXExplicit(objA, objects, constants, customFns, xMin, xMax);
  const fB = evalXExplicit(objB, objects, constants, customFns, xMin, xMax);
  if (!fA || !fB) return null;

  // Search a wide domain around the view & seed so curves extending outside viewport are still found
  const searchMin = Math.min(xMin, seed[0]) - Math.max(20, xMax - xMin);
  const searchMax = Math.max(xMax, seed[0]) + Math.max(20, xMax - xMin);
  const pts = computeIntersections(objA, objB, constants, customFns, searchMin, searchMax, objects);
  if (pts.length < 2) return null;

  const xs = pts.map((p) => p[0]).sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i];
    const b = xs[i + 1];
    if (b - a < 1e-6) continue;
    if (seed[0] < a - 1e-6 || seed[0] > b + 1e-6) continue;

    const yA = fA(seed[0]);
    const yB = fB(seed[0]);
    if (!Number.isFinite(yA) || !Number.isFinite(yB)) continue;
    const loY = Math.min(yA, yB);
    const hiY = Math.max(yA, yB);
    if (seed[1] < loY - 1e-6 || seed[1] > hiY + 1e-6) continue;
    if (hiY - loY < 1e-7) continue; // overlapping curves

    const diff = (x: number) => fA(x) - fB(x);
    const area = simpsonArea(diff, a, b, 256);
    if (area === null || area < 1e-7) continue;

    // Adaptive curve subdivision (refines automatically when zooming in)
    const tol = Math.max(1e-6, (xMax - xMin) * 0.0004);
    const adaptive = (fn: (x: number) => number, x0: number, x1: number, y0: number, y1: number, depth: number): Pt[] => {
      const xm = 0.5 * (x0 + x1);
      const ym = fn(xm);
      if (!Number.isFinite(ym)) return [];
      const dev = Math.abs(ym - 0.5 * (y0 + y1));
      if (depth < 9 && (dev > tol || depth < 4)) {
        const left = adaptive(fn, x0, xm, y0, ym, depth + 1);
        const right = adaptive(fn, xm, x1, ym, y1, depth + 1);
        return [...left, ...right];
      }
      return [[xm, ym], [x1, y1]];
    };
    const ya0 = fA(a);
    const ya1 = fA(b);
    const yb0 = fB(a);
    const yb1 = fB(b);
    if (!Number.isFinite(ya0) || !Number.isFinite(ya1) || !Number.isFinite(yb0) || !Number.isFinite(yb1)) {
      return null;
    }
    const topRing: Pt[] = [[a, ya0], ...adaptive(fA, a, b, ya0, ya1, 0)];
    const botRing: Pt[] = [[a, yb0], ...adaptive(fB, a, b, yb0, yb1, 0)];
    const ring = [...topRing, ...botRing.reverse()];
    const midX = 0.5 * (a + b);
    const midY = 0.5 * (fA(midX) + fB(midX));
    return {
      ringsWorld: [ring],
      area: Number(area.toFixed(6)),
      exact: true,
      centroidWorld: [midX, midY],
      parentIds: [objA.id, objB.id],
      status: 'ok',
    };
  }
  return null;
}

/**
 * General planar grid flood-fill + contour extractor for arbitrary bounded regions
 * (circles, polygons, implicit conics, 3+ boundaries, vertical lines, holes, parametric loops).
 */
function solvePlanarGrid(
  candidates: GraphObject[],
  seed: Pt,
  objects: GraphObject[],
  constants: Record<string, number>,
  customFns: CustomFns,
  viewXMin: number,
  viewXMax: number,
  viewYMin: number,
  viewYMax: number,
): SolvedRegion | null {
  const spanX = Math.max(4, viewXMax - viewXMin);
  const spanY = Math.max(4, viewYMax - viewYMin);
  // Pad well beyond current view so viewport edges do not falsely enclose unbounded regions
  const xMin = viewXMin - spanX * 0.45;
  const xMax = viewXMax + spanX * 0.45;
  const yMin = viewYMin - spanY * 0.45;
  const yMax = viewYMax + spanY * 0.45;

  if (seed[0] <= xMin || seed[0] >= xMax || seed[1] <= yMin || seed[1] >= yMax) {
    return null;
  }

  const N = 180;
  const dx = (xMax - xMin) / N;
  const dy = (yMax - yMin) / N;
  // wall[r * N + c]: 1 if boundary passes through cell
  const wall = new Uint8Array(N * N);
  const touched = new Set<string>();
  const boundaryFields: ((x: number, y: number) => number)[] = [];

  const toCol = (x: number) => Math.floor((x - xMin) / dx);
  const toRow = (y: number) => Math.floor((y - yMin) / dy);
  const markCell = (c: number, r: number, id: string) => {
    if (c >= 0 && c < N && r >= 0 && r < N) {
      wall[r * N + c] = 1;
      touched.add(id);
    }
  };
  const drawSegmentWorld = (x0: number, y0: number, x1: number, y1: number, id: string) => {
    const c0 = toCol(x0);
    const r0 = toRow(y0);
    const c1 = toCol(x1);
    const r1 = toRow(y1);
    const steps = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0), 1);
    if (steps > N * 4) return;
    for (let s = 0; s <= steps; s++) {
      const c = Math.round(c0 + ((c1 - c0) * s) / steps);
      const r = Math.round(r0 + ((r1 - r0) * s) / steps);
      markCell(c, r, id);
    }
  };

  for (const obj of candidates) {
    try {
      if (obj.kind === 'Function' || obj.kind === 'Polar' || obj.kind === 'Parametric') {
        if (obj.kind === 'Function') {
          const fn = compile(
            obj.formula.replace(/^\s*(?:y|[a-zA-Z]\w*\s*\(\s*x\s*\))\s*=/, ''),
            constants,
            'x',
            customFns,
          );
          boundaryFields.push((x, y) => y - fn(x, 0));
        }
        const sample = curve(obj, constants, 2, customFns);
        const lo = obj.kind === 'Function' ? xMin : 0;
        const hi = obj.kind === 'Function' ? xMax : 2 * Math.PI;
        const samples = 480;
        let prev: number[] | null = null;
        for (let i = 0; i <= samples; i++) {
          const t = lo + ((hi - lo) * i) / samples;
          const p = sample(t);
          if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) {
            prev = null;
            continue;
          }
          if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < spanY * 0.5) {
            drawSegmentWorld(prev[0], prev[1], p[0], p[1], obj.id);
          }
          prev = p;
        }
      } else if (obj.kind === 'Line' || obj.kind === 'Ray' || obj.kind === 'Segment' || obj.kind === 'Vector') {
        const c = resolveLinearCoords(obj, objects, constants, customFns, xMin, xMax);
        if (!c || c.length !== 4) continue;
        const ldx = c[2] - c[0];
        const ldy = c[3] - c[1];
        const len = Math.hypot(ldx, ldy);
        if (len > EPS) {
          boundaryFields.push((x, y) => ((x - c[0]) * ldy - (y - c[1]) * ldx) / len);
        }
        if (obj.kind === 'Line' || obj.kind === 'Ray') {
          if (len > EPS) {
            const radius = Math.hypot(xMax - xMin, yMax - yMin) / len;
            const center = (((xMin + xMax) / 2 - c[0]) * ldx + ((yMin + yMax) / 2 - c[1]) * ldy) / len ** 2;
            const lo = obj.kind === 'Ray' ? Math.max(0, center - radius) : center - radius;
            const hi = center + radius;
            if (hi >= lo) drawSegmentWorld(
              c[0] + ldx * lo, c[1] + ldy * lo,
              c[0] + ldx * hi, c[1] + ldy * hi,
              obj.id,
            );
          }
        } else {
          drawSegmentWorld(c[0], c[1], c[2], c[3], obj.id);
        }
      } else if (obj.kind === 'Circle') {
        const c = obj.formula
          .replace(/;\s*$/, '')
          .split(/[,;]/)
          .map((t) => compile(t, constants, '', customFns)(0, 0));
        if (c.length === 3 && c[2] > 0) {
          boundaryFields.push((x, y) => Math.hypot(x - c[0], y - c[1]) - c[2]);
          const segs = 180;
          for (let i = 0; i < segs; i++) {
            const a0 = (2 * Math.PI * i) / segs;
            const a1 = (2 * Math.PI * (i + 1)) / segs;
            drawSegmentWorld(
              c[0] + c[2] * Math.cos(a0),
              c[1] + c[2] * Math.sin(a0),
              c[0] + c[2] * Math.cos(a1),
              c[1] + c[2] * Math.sin(a1),
              obj.id,
            );
          }
        }
      } else if (obj.kind === 'Polygon') {
        const a = obj.formula
          .replace(/;\s*$/, '')
          .split(/[,;]/)
          .map((t) => compile(t, constants, '', customFns)(0, 0));
        for (let i = 0; i < a.length; i += 2) {
          const j = (i + 2) % a.length;
          drawSegmentWorld(a[i], a[i + 1], a[j], a[j + 1], obj.id);
        }
      } else if (obj.kind === 'Implicit') {
        const sides = obj.formula.split('=');
        if (sides.length === 2) {
          const lhs = compile(sides[0], constants, 'xy', customFns);
          const rhs = compile(sides[1], constants, 'xy', customFns);
          boundaryFields.push((x, y) => lhs(x, y) - rhs(x, y));
          const vals = new Float64Array((N + 1) * (N + 1));
          for (let r = 0; r <= N; r++) {
            const y = yMin + r * dy;
            for (let c = 0; c <= N; c++) {
              const x = xMin + c * dx;
              vals[r * (N + 1) + c] = lhs(x, y) - rhs(x, y);
            }
          }
          for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
              const v0 = vals[r * (N + 1) + c];
              const v1 = vals[r * (N + 1) + c + 1];
              const v2 = vals[(r + 1) * (N + 1) + c];
              const v3 = vals[(r + 1) * (N + 1) + c + 1];
              const s0 = v0 >= 0;
              if (
                Number.isFinite(v0) &&
                Number.isFinite(v1) &&
                Number.isFinite(v2) &&
                Number.isFinite(v3) &&
                (s0 !== (v1 >= 0) || s0 !== (v2 >= 0) || s0 !== (v3 >= 0))
              ) {
                markCell(c, r, obj.id);
              }
            }
          }
        }
      }
    } catch {
      // Skip invalid candidate
    }
  }

  const sc = toCol(seed[0]);
  const sr = toRow(seed[1]);
  if (sc <= 0 || sc >= N - 1 || sr <= 0 || sr >= N - 1 || wall[sr * N + sc]) return null;

  const visited = new Uint8Array(N * N);
  const queue = new Int32Array(N * N);
  let head = 0;
  let tail = 0;
  queue[tail++] = sr * N + sc;
  visited[sr * N + sc] = 1;

  let sumX = 0;
  let sumY = 0;
  let count = 0;

  while (head < tail) {
    const idx = queue[head++];
    const r = Math.floor(idx / N);
    const c = idx % N;
    if (r === 0 || r === N - 1 || c === 0 || c === N - 1) {
      return {
        ringsWorld: [],
        area: Infinity,
        exact: false,
        centroidWorld: seed,
        parentIds: [...touched],
        status: 'unbounded',
        message: 'Region is unbounded or not enclosed.',
      };
    }
    count++;
    sumX += xMin + (c + 0.5) * dx;
    sumY += yMin + (r + 0.5) * dy;

    const neighbors = [idx - 1, idx + 1, idx - N, idx + N];
    for (const nIdx of neighbors) {
      if (!visited[nIdx] && !wall[nIdx]) {
        visited[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  if (count < 2) return null;

  // Extract directed boundary edges around visited cells and chain into closed loops
  type Edge = { x0: number; y0: number; x1: number; y1: number; used: boolean };
  const edges: Edge[] = [];
  const edgeMap = new Map<string, Edge[]>();
  const addEdge = (x0: number, y0: number, x1: number, y1: number) => {
    const e: Edge = { x0, y0, x1, y1, used: false };
    edges.push(e);
    const key = `${x0},${y0}`;
    const list = edgeMap.get(key);
    if (list) list.push(e);
    else edgeMap.set(key, [e]);
  };
  for (let r = 1; r < N - 1; r++) {
    for (let c = 1; c < N - 1; c++) {
      if (!visited[r * N + c]) continue;
      if (!visited[(r - 1) * N + c]) addEdge(c, r, c + 1, r);
      if (!visited[r * N + (c + 1)]) addEdge(c + 1, r, c + 1, r + 1);
      if (!visited[(r + 1) * N + c]) addEdge(c + 1, r + 1, c, r + 1);
      if (!visited[r * N + (c - 1)]) addEdge(c, r + 1, c, r);
    }
  }

  const loops: Pt[][] = [];
  for (const start of edges) {
    if (start.used) continue;
    const loop: Pt[] = [];
    let cur: Edge | undefined = start;
    while (cur && !cur.used) {
      cur.used = true;
      loop.push([xMin + cur.x0 * dx, yMin + cur.y0 * dy]);
      const nextList = edgeMap.get(`${cur.x1},${cur.y1}`);
      cur = nextList?.find((e) => !e.used);
    }
    if (loop.length >= 3) loops.push(loop);
  }

  // Smooth grid corners and snap each vertex onto the nearest boundary curve
  const maxSnap = 3.5 * Math.hypot(dx, dy);
  const h = Math.min(dx, dy) * 0.04;
  const ringsWorld: Pt[][] = loops.map((rawLoop) => {
    const n = rawLoop.length;
    let smoothed: Pt[] = rawLoop;
    for (let pass = 0; pass < 2; pass++) {
      smoothed = smoothed.map((p, i) => {
        const prev = smoothed[(i - 1 + n) % n];
        const next = smoothed[(i + 1) % n];
        return [0.25 * prev[0] + 0.5 * p[0] + 0.25 * next[0], 0.25 * prev[1] + 0.5 * p[1] + 0.25 * next[1]];
      });
    }
    if (!boundaryFields.length) return smoothed;
    return smoothed.map(([sx, sy]) => {
      let bestPt: Pt = [sx, sy];
      let bestDist = maxSnap;
      for (const field of boundaryFields) {
        let x = sx;
        let y = sy;
        let ok = true;
        for (let step = 0; step < 8; step++) {
          const fv = field(x, y);
          if (!Number.isFinite(fv)) {
            ok = false;
            break;
          }
          if (Math.abs(fv) < 1e-7) break;
          const fx = (field(x + h, y) - field(x - h, y)) / (2 * h);
          const fy = (field(x, y + h) - field(x, y - h)) / (2 * h);
          const g2 = fx * fx + fy * fy;
          if (!Number.isFinite(g2) || g2 < 1e-12) {
            ok = false;
            break;
          }
          x -= (fv * fx) / g2;
          y -= (fv * fy) / g2;
        }
        if (ok && Math.abs(field(x, y)) < 1e-3) {
          const d = Math.hypot(x - sx, y - sy);
          if (d < bestDist) {
            bestDist = d;
            bestPt = [x, y];
          }
        }
      }
      return bestPt;
    });
  });

  // Compute shoelace area across outer & hole loops
  let polyArea = 0;
  for (const ring of ringsWorld) {
    let a = 0;
    for (let i = 0; i < ring.length; i++) {
      const p0 = ring[i];
      const p1 = ring[(i + 1) % ring.length];
      a += p0[0] * p1[1] - p1[0] * p0[1];
    }
    polyArea += 0.5 * a;
  }
  const finalArea = Math.abs(polyArea) > 1e-6 ? Math.abs(polyArea) : count * dx * dy;

  return {
    ringsWorld,
    area: Number(finalArea.toFixed(4)),
    exact: false,
    centroidWorld: [sumX / count, sumY / count],
    parentIds: candidates.map((c) => c.id),
    status: 'ok',
  };
}

function pointInPolygon(pt: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0],
      yi = poly[i][1];
    const xj = poly[j][0],
      yj = poly[j][1];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi + 1e-18) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function extractImplicitLoops(
  F: (x: number, y: number) => number,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
): Pt[][] {
  const M = 160;
  const dx = (xMax - xMin) / M;
  const dy = (yMax - yMin) / M;
  if (!(dx > 0 && dy > 0)) return [];
  const vals = new Float64Array((M + 1) * (M + 1));
  for (let r = 0; r <= M; r++) {
    const y = yMin + r * dy;
    for (let c = 0; c <= M; c++) {
      vals[r * (M + 1) + c] = F(xMin + c * dx, y);
    }
  }
  type Seg = { p0: Pt; p1: Pt; k0: string; k1: string; used: boolean };
  const segs: Seg[] = [];
  const adj = new Map<string, Seg[]>();
  const addSeg = (p0: Pt, p1: Pt, k0: string, k1: string) => {
    const s: Seg = { p0, p1, k0, k1, used: false };
    segs.push(s);
    const l0 = adj.get(k0);
    if (l0) l0.push(s);
    else adj.set(k0, [s]);
    const l1 = adj.get(k1);
    if (l1) l1.push(s);
    else adj.set(k1, [s]);
  };
  const interp = (x0: number, y0: number, v0: number, x1: number, y1: number, v1: number): Pt => {
    const denom = v0 - v1;
    const t = Math.abs(denom) < 1e-12 ? 0.5 : Math.min(1, Math.max(0, v0 / denom));
    return [x0 + t * (x1 - x0), y0 + t * (y1 - y0)];
  };

  for (let r = 0; r < M; r++) {
    const y0 = yMin + r * dy;
    const y1 = y0 + dy;
    for (let c = 0; c < M; c++) {
      const x0 = xMin + c * dx;
      const x1 = x0 + dx;
      const v0 = vals[r * (M + 1) + c]; // bottom-left (0)
      const v1 = vals[r * (M + 1) + c + 1]; // bottom-right (1)
      const v2 = vals[(r + 1) * (M + 1) + c + 1]; // top-right (2)
      const v3 = vals[(r + 1) * (M + 1) + c]; // top-left (3)
      if (!Number.isFinite(v0) || !Number.isFinite(v1) || !Number.isFinite(v2) || !Number.isFinite(v3)) continue;
      const cross: { pt: Pt; key: string }[] = [];
      if ((v0 >= 0) !== (v1 >= 0)) cross.push({ pt: interp(x0, y0, v0, x1, y0, v1), key: `h:${r}:${c}` });
      if ((v1 >= 0) !== (v2 >= 0)) cross.push({ pt: interp(x1, y0, v1, x1, y1, v2), key: `v:${r}:${c + 1}` });
      if ((v2 >= 0) !== (v3 >= 0)) cross.push({ pt: interp(x1, y1, v2, x0, y1, v3), key: `h:${r + 1}:${c}` });
      if ((v3 >= 0) !== (v0 >= 0)) cross.push({ pt: interp(x0, y1, v3, x0, y0, v0), key: `v:${r}:${c}` });
      if (cross.length === 2) {
        addSeg(cross[0].pt, cross[1].pt, cross[0].key, cross[1].key);
      } else if (cross.length === 4) {
        addSeg(cross[0].pt, cross[1].pt, cross[0].key, cross[1].key);
        addSeg(cross[2].pt, cross[3].pt, cross[2].key, cross[3].key);
      }
    }
  }

  const loops: Pt[][] = [];
  for (const start of segs) {
    if (start.used) continue;
    start.used = true;
    const loop: Pt[] = [start.p0, start.p1];
    let curKey = start.k1;
    while (curKey !== start.k0) {
      const next = adj.get(curKey)?.find((s) => !s.used);
      if (!next) break;
      next.used = true;
      if (next.k0 === curKey) {
        loop.push(next.p1);
        curKey = next.k1;
      } else {
        loop.push(next.p0);
        curKey = next.k0;
      }
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

function solveClosedClipIntersection(
  candidates: GraphObject[],
  seed: Pt,
  objects: GraphObject[],
  constants: Record<string, number>,
  customFns: CustomFns,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  quadrantMask = 0,
): SolvedRegion | null {
  const clipShapes: ClipShape[] = [];
  const excludeShapes: ClipShape[] = [];
  const predicates: ((x: number, y: number) => boolean)[] = [];
  const parentIds: string[] = [];
  let boxMinX = xMin - (xMax - xMin);
  let boxMaxX = xMax + (xMax - xMin);
  let boxMinY = yMin - (yMax - yMin);
  let boxMaxY = yMax + (yMax - yMin);
  let hasClosedBound = false;

  for (const obj of candidates) {
    try {
      if (obj.kind === 'Circle') {
        const c = obj.formula
          .replace(/;\s*$/, '')
          .split(/[,;]/)
          .map((t) => compile(t, constants, '', customFns)(0, 0));
        if (c.length === 3 && c[2] > 0) {
          const shape: ClipShape = { kind: 'circle', cx: c[0], cy: c[1], r: c[2] };
          if (Math.hypot(seed[0] - c[0], seed[1] - c[1]) < c[2]) {
            clipShapes.push(shape);
            predicates.push((x, y) => Math.hypot(x - c[0], y - c[1]) <= c[2]);
            parentIds.push(obj.id);
            boxMinX = Math.max(boxMinX, c[0] - c[2]);
            boxMaxX = Math.min(boxMaxX, c[0] + c[2]);
            boxMinY = Math.max(boxMinY, c[1] - c[2]);
            boxMaxY = Math.min(boxMaxY, c[1] + c[2]);
            hasClosedBound = true;
          } else {
            excludeShapes.push(shape);
            predicates.push((x, y) => Math.hypot(x - c[0], y - c[1]) >= c[2]);
            parentIds.push(obj.id);
          }
        }
      } else if (obj.kind === 'Polygon') {
        const a = obj.formula
          .replace(/;\s*$/, '')
          .split(/[,;]/)
          .map((t) => compile(t, constants, '', customFns)(0, 0));
        if (a.length >= 6 && a.length % 2 === 0) {
          const pts: Pt[] = [];
          for (let i = 0; i < a.length; i += 2) pts.push([a[i], a[i + 1]]);
          const shape: ClipShape = { kind: 'polygon', pts };
          if (pointInPolygon(seed, pts)) {
            clipShapes.push(shape);
            predicates.push((x, y) => pointInPolygon([x, y], pts));
            parentIds.push(obj.id);
            boxMinX = Math.max(boxMinX, Math.min(...pts.map((p) => p[0])));
            boxMaxX = Math.min(boxMaxX, Math.max(...pts.map((p) => p[0])));
            boxMinY = Math.max(boxMinY, Math.min(...pts.map((p) => p[1])));
            boxMaxY = Math.min(boxMaxY, Math.max(...pts.map((p) => p[1])));
            hasClosedBound = true;
          } else {
            excludeShapes.push(shape);
            predicates.push((x, y) => !pointInPolygon([x, y], pts));
            parentIds.push(obj.id);
          }
        }
      } else if (obj.kind === 'Implicit') {
        const sides = obj.formula.split('=');
        if (sides.length !== 2) continue;
        const lhs = compile(sides[0], constants, 'xy', customFns);
        const rhs = compile(sides[1], constants, 'xy', customFns);
        const F = (x: number, y: number) => lhs(x, y) - rhs(x, y);
        const fSeed = F(seed[0], seed[1]);
        if (!Number.isFinite(fSeed) || Math.abs(fSeed) < 1e-9) continue;
        const span = Math.max(xMax - xMin, yMax - yMin);
        const far = span * 1.5 + 5;
        const fOut = [F(far, far), F(-far, far), F(far, -far), F(-far, -far)];
        const outSign = Math.sign(fOut[0]);
        if (outSign !== 0 && fOut.every((v) => Number.isFinite(v) && Math.sign(v) === outSign)) {
          let bx0 = Math.min(xMin, seed[0]) - span * 0.6;
          let bx1 = Math.max(xMax, seed[0]) + span * 0.6;
          let by0 = Math.min(yMin, seed[1]) - span * 0.6;
          let by1 = Math.max(yMax, seed[1]) + span * 0.6;
          for (let expand = 0; expand < 4; expand++) {
            const edgeClear = [
              F(bx0, seed[1]),
              F(bx1, seed[1]),
              F(seed[0], by0),
              F(seed[0], by1),
              F(bx0, by0),
              F(bx1, by0),
              F(bx0, by1),
              F(bx1, by1),
            ].every((v) => Number.isFinite(v) && Math.sign(v) === outSign);
            if (edgeClear) break;
            const w = bx1 - bx0;
            const h = by1 - by0;
            bx0 -= w * 0.5;
            bx1 += w * 0.5;
            by0 -= h * 0.5;
            by1 += h * 0.5;
          }
          const loops = extractImplicitLoops(F, bx0, bx1, by0, by1);
          if (loops.length) {
            const shape: ClipShape = { kind: 'path', ringsWorld: loops };
            if (fSeed * outSign < 0) {
              clipShapes.push(shape);
              predicates.push((x, y) => F(x, y) * outSign <= 0);
              parentIds.push(obj.id);
              for (const ring of loops) {
                boxMinX = Math.max(boxMinX, Math.min(...ring.map((p) => p[0])));
                boxMaxX = Math.min(boxMaxX, Math.max(...ring.map((p) => p[0])));
                boxMinY = Math.max(boxMinY, Math.min(...ring.map((p) => p[1])));
                boxMaxY = Math.min(boxMaxY, Math.max(...ring.map((p) => p[1])));
              }
              hasClosedBound = true;
            } else {
              excludeShapes.push(shape);
              predicates.push((x, y) => F(x, y) * outSign >= 0);
              parentIds.push(obj.id);
            }
          }
        }
      }
    } catch {
      // skip
    }
  }

  if (!hasClosedBound || !clipShapes.length) return null;

  // Include any Line/Axis half-plane constraints that pass through the closed bounding box
  for (const obj of candidates) {
    if (obj.kind !== 'Line') continue;
    try {
      const c = resolveLinearCoords(obj, objects, constants, customFns, xMin, xMax);
      if (!c || c.length !== 4) continue;
      const [x1, y1, x2, y2] = c;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < EPS) continue;
      const side = (x: number, y: number) => ((x - x1) * dy - (y - y1) * dx) / len;
      const sSeed = side(seed[0], seed[1]);
      if (Math.abs(sSeed) < 1e-8) continue;
      const corners: Pt[] = [
        [boxMinX, boxMinY],
        [boxMaxX, boxMinY],
        [boxMaxX, boxMaxY],
        [boxMinX, boxMaxY],
      ];
      // Only clip by this line if it actually splits the bounding box
      if (corners.some((p) => side(p[0], p[1]) * sSeed < 0)) {
        const big = Math.max(boxMaxX - boxMinX, boxMaxY - boxMinY) * 4 + 10;
        const ux = dx / len;
        const uy = dy / len;
        const nx = sSeed >= 0 ? uy : -uy;
        const ny = sSeed >= 0 ? -ux : ux;
        const halfPlane: Pt[] = [
          [x1 - ux * big, y1 - uy * big],
          [x1 + ux * big, y1 + uy * big],
          [x1 + ux * big + nx * big, y1 + uy * big + ny * big],
          [x1 - ux * big + nx * big, y1 - uy * big + ny * big],
        ];
        clipShapes.push({ kind: 'polygon', pts: halfPlane });
        predicates.push((x, y) => side(x, y) * sSeed >= 0);
        parentIds.push(obj.id);
      }
    } catch {
      // skip
    }
  }

  // Separate area & centroid calculation via 2D midpoint quadrature over the tight bounding box,
  // using BFS from the seed cell to isolate ONLY the connected component containing the seed.
  if (!(boxMaxX > boxMinX && boxMaxY > boxMinY)) return null;
  const Q = 160;
  const qdx = (boxMaxX - boxMinX) / Q;
  const qdy = (boxMaxY - boxMinY) / Q;
  const inside = new Uint8Array(Q * Q);
  const insideUnclipped = new Uint8Array(Q * Q);
  let totalHits = 0;
  let unclippedMask = 0;
  for (let r = 0; r < Q; r++) {
    const y = boxMinY + (r + 0.5) * qdy;
    for (let c = 0; c < Q; c++) {
      const x = boxMinX + (c + 0.5) * qdx;
      if (predicates.every((pred) => pred(x, y))) {
        insideUnclipped[r * Q + c] = 1;
        unclippedMask |= quadrantMaskForPt(x, y);
        if (inQuadrantMask(x, y, quadrantMask)) {
          inside[r * Q + c] = 1;
          totalHits++;
        }
      }
    }
  }
  if (totalHits === 0) return null;

  const sc = Math.min(Q - 1, Math.max(0, Math.floor((seed[0] - boxMinX) / qdx)));
  const sr = Math.min(Q - 1, Math.max(0, Math.floor((seed[1] - boxMinY) / qdy)));
  // Find nearest inside cell (if quadrantMask shifted the active region away from original click)
  let startIdx = -1;
  if (inside[sr * Q + sc]) {
    startIdx = sr * Q + sc;
  } else {
    let bestD2 = Infinity;
    for (let r = 0; r < Q; r++) {
      for (let c = 0; c < Q; c++) {
        if (!inside[r * Q + c]) continue;
        const d2 = (r - sr) * (r - sr) + (c - sc) * (c - sc);
        if (d2 < bestD2) {
          bestD2 = d2;
          startIdx = r * Q + c;
        }
      }
    }
  }
  if (startIdx < 0) return null;

  const compVisited = new Uint8Array(Q * Q);
  const q = new Int32Array(Q * Q);
  let qHead = 0;
  let qTail = 0;
  q[qTail++] = startIdx;
  compVisited[startIdx] = 1;
  let hits = 0;
  let sumX = 0;
  let sumY = 0;
  let compMinC = Q;
  let compMaxC = -1;
  let compMinR = Q;
  let compMaxR = -1;
  while (qHead < qTail) {
    const idx = q[qHead++];
    const r = Math.floor(idx / Q);
    const c = idx % Q;
    hits++;
    sumX += boxMinX + (c + 0.5) * qdx;
    sumY += boxMinY + (r + 0.5) * qdy;
    if (c < compMinC) compMinC = c;
    if (c > compMaxC) compMaxC = c;
    if (r < compMinR) compMinR = r;
    if (r > compMaxR) compMaxR = r;
    if (c > 0 && inside[idx - 1] && !compVisited[idx - 1]) {
      compVisited[idx - 1] = 1;
      q[qTail++] = idx - 1;
    }
    if (c + 1 < Q && inside[idx + 1] && !compVisited[idx + 1]) {
      compVisited[idx + 1] = 1;
      q[qTail++] = idx + 1;
    }
    if (r > 0 && inside[idx - Q] && !compVisited[idx - Q]) {
      compVisited[idx - Q] = 1;
      q[qTail++] = idx - Q;
    }
    if (r + 1 < Q && inside[idx + Q] && !compVisited[idx + Q]) {
      compVisited[idx + Q] = 1;
      q[qTail++] = idx + Q;
    }
  }
  if (hits === 0) return null;

  // If multiple disconnected components exist (e.g. left & right crescents of Ellipse \ Circle),
  // clip natively to the tight bounding box of the selected connected component.
  if (totalHits > hits + 4) {
    const cX0 = boxMinX + Math.max(0, compMinC - 1) * qdx;
    const cX1 = boxMinX + Math.min(Q, compMaxC + 2) * qdx;
    const cY0 = boxMinY + Math.max(0, compMinR - 1) * qdy;
    const cY1 = boxMinY + Math.min(Q, compMaxR + 2) * qdy;
    clipShapes.push({
      kind: 'polygon',
      pts: [
        [cX0, cY0],
        [cX1, cY0],
        [cX1, cY1],
        [cX0, cY1],
      ],
    });
  }
  if (quadrantMask && quadrantMask !== 15) {
    const big = Math.max(boxMaxX - boxMinX, boxMaxY - boxMinY, 20) * 4;
    const qBoxes: Pt[][] = [];
    if (quadrantMask & 1) qBoxes.push([[0, 0], [big, 0], [big, big], [0, big]]);
    if (quadrantMask & 2) qBoxes.push([[-big, 0], [0, 0], [0, big], [-big, big]]);
    if (quadrantMask & 4) qBoxes.push([[-big, -big], [0, -big], [0, 0], [-big, 0]]);
    if (quadrantMask & 8) qBoxes.push([[0, -big], [big, -big], [big, 0], [0, 0]]);
    if (qBoxes.length === 1) {
      clipShapes.push({ kind: 'polygon', pts: qBoxes[0] });
    } else if (qBoxes.length > 1) {
      clipShapes.push({ kind: 'path', ringsWorld: qBoxes });
    }
  }
  const area = hits * qdx * qdy;

  return {
    ringsWorld: [
      [
        [boxMinX, boxMinY],
        [boxMaxX, boxMinY],
        [boxMaxX, boxMaxY],
        [boxMinX, boxMaxY],
      ],
    ],
    clipShapes,
    excludeShapes: excludeShapes.length ? excludeShapes : undefined,
    quadrants: unclippedMask,
    area: Number(area.toFixed(4)),
    exact: false,
    centroidWorld: [sumX / hits, sumY / hits],
    parentIds,
    status: 'ok',
  };
}

export function solveBoundedRegion(
  candidates: GraphObject[],
  seed: Pt,
  objects: GraphObject[],
  constants: Record<string, number>,
  customFns: CustomFns,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  quadrantMask = 0,
): SolvedRegion | null {
  if (!candidates.length) return null;

  // 1. Try native SVG clipPath intersection for closed primitives (Circle, Ellipse/Implicit, Polygon, + Line half-planes)
  const closedClip = solveClosedClipIntersection(
    candidates,
    seed,
    objects,
    constants,
    customFns,
    xMin,
    xMax,
    yMin,
    yMax,
    quadrantMask,
  );
  if (closedClip) return closedClip;

  // 2. Try exact 1D intersection + Simpson integration for every pair of x-explicit curves/lines
  const xExplicit = candidates.filter(isXExplicit);
  let bestExact: SolvedRegion | null = null;
  for (let i = 0; i < xExplicit.length; i++) {
    for (let j = i + 1; j < xExplicit.length; j++) {
      const res = solveTwoXExplicit(
        xExplicit[i],
        xExplicit[j],
        seed,
        objects,
        constants,
        customFns,
        xMin,
        xMax,
      );
      if (res && (!bestExact || res.area < bestExact.area)) {
        bestExact = res;
      }
    }
  }
  if (bestExact) return bestExact;

  // 3. Fallback to general planar grid solver for open implicit/parametric/3+ boundary regions
  return solvePlanarGrid(
    candidates,
    seed,
    objects,
    constants,
    customFns,
    xMin,
    xMax,
    yMin,
    yMax,
  );
}
