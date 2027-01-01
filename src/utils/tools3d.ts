import { compile } from './graphMath';
import { createObject, type GraphObject, type Kind } from './graphProject';

export type Input3D = 'Point' | 'Segment' | 'Line' | 'Vector' | 'Plane' | 'Sphere' | 'Surface';

export interface Tool3D {
  name: string;
  category: 'Points & Intersections' | 'Vectors, Lines & Planes' | 'Solids & Surfaces' | 'Measurements & Calculus';
  inputs: { label: string; accept: Input3D[] }[];
  params?: { label: string; defaultValue: string }[];
  guide: string;
  build: (
    inputs: GraphObject[],
    params: string[],
    constants: Record<string, number>,
    nextIndex: number,
  ) => GraphObject[];
}

function nums(src: string, constants: Record<string, number>): number[] {
  return src
    .split(/[;,]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => compile(s, constants)(0, 0));
}

function pt3(o: GraphObject, constants: Record<string, number>): [number, number, number] {
  const a = nums(o.formula, constants);
  if (a.length !== 3 || !a.every(Number.isFinite)) throw Error(`Invalid 3D point "${o.name}".`);
  return [a[0], a[1], a[2]];
}

function linear3(o: GraphObject, constants: Record<string, number>): [[number, number, number], [number, number, number]] {
  const a = nums(o.formula, constants);
  if (a.length !== 6 || !a.every(Number.isFinite)) throw Error(`Invalid 3D ${o.kind.toLowerCase()} "${o.name}".`);
  return [
    [a[0], a[1], a[2]],
    [a[3], a[4], a[5]],
  ];
}

function plane4(o: GraphObject, constants: Record<string, number>): [number, number, number, number] {
  const a = nums(o.formula, constants);
  if (a.length !== 4 || !a.every(Number.isFinite) || Math.hypot(a[0], a[1], a[2]) < 1e-9) {
    throw Error(`Invalid plane "${o.name}".`);
  }
  return [a[0], a[1], a[2], a[3]];
}

function sphere4(o: GraphObject, constants: Record<string, number>): [number, number, number, number] {
  const a = nums(o.formula, constants);
  if (a.length !== 4 || !a.every(Number.isFinite) || a[3] <= 0) {
    throw Error(`Invalid sphere "${o.name}".`);
  }
  return [a[0], a[1], a[2], a[3]];
}

function fmt(n: number): string {
  return String(Number(n.toFixed(4)));
}

function makeObj(kind: Kind, name: string, formula: string, index: number, domain = ''): GraphObject {
  const base = createObject(kind, '3D', index);
  return { ...base, name, formula, domain: domain || base.domain };
}

export const TOOLS_3D: Tool3D[] = [
  // Points & Intersections
  {
    name: 'Midpoint (3D)',
    category: 'Points & Intersections',
    inputs: [
      { label: 'Point 1', accept: ['Point'] },
      { label: 'Point 2', accept: ['Point'] },
    ],
    guide: 'Select two 3D points to construct their exact midpoint.',
    build: ([p1, p2], _params, c, idx) => {
      const a = pt3(p1, c),
        b = pt3(p2, c);
      return [
        makeObj(
          'Point',
          `Mid(${p1.name}, ${p2.name})`,
          `${fmt((a[0] + b[0]) / 2)}, ${fmt((a[1] + b[1]) / 2)}, ${fmt((a[2] + b[2]) / 2)}`,
          idx,
        ),
      ];
    },
  },
  {
    name: 'Line-Plane intersection',
    category: 'Points & Intersections',
    inputs: [
      { label: 'Line or Segment', accept: ['Line', 'Segment'] },
      { label: 'Plane', accept: ['Plane'] },
    ],
    guide: 'Select a 3D line (or segment) and a plane to find their intersection point.',
    build: ([lin, pln], _params, c, idx) => {
      const [p0, p1] = linear3(lin, c);
      const [A, B, C, D] = plane4(pln, c);
      const dx = p1[0] - p0[0],
        dy = p1[1] - p0[1],
        dz = p1[2] - p0[2];
      const denom = A * dx + B * dy + C * dz;
      if (Math.abs(denom) < 1e-9) throw Error('Line is parallel to the plane.');
      const t = (D - (A * p0[0] + B * p0[1] + C * p0[2])) / denom;
      if (lin.kind === 'Segment' && (t < -1e-6 || t > 1 + 1e-6)) {
        throw Error('Segment does not reach the plane.');
      }
      return [
        makeObj(
          'Point',
          `Intersect(${lin.name}, ${pln.name})`,
          `${fmt(p0[0] + t * dx)}, ${fmt(p0[1] + t * dy)}, ${fmt(p0[2] + t * dz)}`,
          idx,
        ),
      ];
    },
  },
  {
    name: 'Line-Sphere intersection',
    category: 'Points & Intersections',
    inputs: [
      { label: 'Line or Segment', accept: ['Line', 'Segment'] },
      { label: 'Sphere', accept: ['Sphere'] },
    ],
    guide: 'Select a 3D line (or segment) and a sphere to construct intersection point(s).',
    build: ([lin, sph], _params, c, idx) => {
      const [p0, p1] = linear3(lin, c);
      const [cx, cy, cz, r] = sphere4(sph, c);
      const dx = p1[0] - p0[0],
        dy = p1[1] - p0[1],
        dz = p1[2] - p0[2];
      const ox = p0[0] - cx,
        oy = p0[1] - cy,
        oz = p0[2] - cz;
      const a = dx * dx + dy * dy + dz * dz;
      if (a < 1e-12) throw Error('Line needs two distinct points.');
      const b = 2 * (ox * dx + oy * dy + oz * dz);
      const cc = ox * ox + oy * oy + oz * oz - r * r;
      const disc = b * b - 4 * a * cc;
      if (disc < -1e-7) throw Error('Line does not intersect the sphere.');
      const root = Math.sqrt(Math.max(0, disc));
      const ts = disc < 1e-7 ? [-b / (2 * a)] : [(-b - root) / (2 * a), (-b + root) / (2 * a)];
      const validTs = lin.kind === 'Segment' ? ts.filter((t) => t >= -1e-6 && t <= 1 + 1e-6) : ts;
      if (!validTs.length) throw Error('Segment does not intersect the sphere.');
      return validTs.map((t, k) =>
        makeObj(
          'Point',
          `Hit ${k + 1}`,
          `${fmt(p0[0] + t * dx)}, ${fmt(p0[1] + t * dy)}, ${fmt(p0[2] + t * dz)}`,
          idx + k,
        ),
      );
    },
  },
  {
    name: 'Project point to plane',
    category: 'Points & Intersections',
    inputs: [
      { label: 'Point', accept: ['Point'] },
      { label: 'Plane', accept: ['Plane'] },
    ],
    guide: 'Drops the perpendicular foot from a 3D point onto a plane.',
    build: ([pt, pln], _params, c, idx) => {
      const p = pt3(pt, c);
      const [A, B, C, D] = plane4(pln, c);
      const t = (D - (A * p[0] + B * p[1] + C * p[2])) / (A * A + B * B + C * C);
      return [
        makeObj(
          'Point',
          `Proj(${pt.name})`,
          `${fmt(p[0] + t * A)}, ${fmt(p[1] + t * B)}, ${fmt(p[2] + t * C)}`,
          idx,
        ),
      ];
    },
  },

  // Vectors, Lines & Planes
  {
    name: 'Segment (3D)',
    category: 'Vectors, Lines & Planes',
    inputs: [
      { label: 'Start point', accept: ['Point'] },
      { label: 'End point', accept: ['Point'] },
    ],
    guide: 'Constructs a finite 3D segment between two points.',
    build: ([p1, p2], _params, c, idx) => {
      const a = pt3(p1, c),
        b = pt3(p2, c);
      return [makeObj('Segment', `Seg(${p1.name}, ${p2.name})`, `${a.map(fmt).join(', ')}; ${b.map(fmt).join(', ')}`, idx)];
    },
  },
  {
    name: 'Line (3D)',
    category: 'Vectors, Lines & Planes',
    inputs: [
      { label: 'Point 1', accept: ['Point'] },
      { label: 'Point 2', accept: ['Point'] },
    ],
    guide: 'Constructs an infinite 3D line through two points.',
    build: ([p1, p2], _params, c, idx) => {
      const a = pt3(p1, c),
        b = pt3(p2, c);
      return [makeObj('Line', `Line(${p1.name}, ${p2.name})`, `${a.map(fmt).join(', ')}; ${b.map(fmt).join(', ')}`, idx)];
    },
  },
  {
    name: 'Vector (3D)',
    category: 'Vectors, Lines & Planes',
    inputs: [
      { label: 'Tail point', accept: ['Point'] },
      { label: 'Head point', accept: ['Point'] },
    ],
    guide: 'Constructs a 3D vector from the tail point to the head point.',
    build: ([p1, p2], _params, c, idx) => {
      const a = pt3(p1, c),
        b = pt3(p2, c);
      return [makeObj('Vector', `Vec(${p1.name}, ${p2.name})`, `${a.map(fmt).join(', ')}; ${b.map(fmt).join(', ')}`, idx)];
    },
  },
  {
    name: 'Cross product',
    category: 'Vectors, Lines & Planes',
    inputs: [
      { label: 'Vector u', accept: ['Vector'] },
      { label: 'Vector v', accept: ['Vector'] },
    ],
    guide: 'Computes u × v starting at the tail of u.',
    build: ([v1, v2], _params, c, idx) => {
      const [a0, a1] = linear3(v1, c);
      const [b0, b1] = linear3(v2, c);
      const ux = a1[0] - a0[0], uy = a1[1] - a0[1], uz = a1[2] - a0[2];
      const vx = b1[0] - b0[0], vy = b1[1] - b0[1], vz = b1[2] - b0[2];
      const cx = uy * vz - uz * vy;
      const cy = uz * vx - ux * vz;
      const cz = ux * vy - uy * vx;
      return [
        makeObj(
          'Vector',
          `${v1.name} × ${v2.name}`,
          `${a0.map(fmt).join(', ')}; ${[a0[0] + cx, a0[1] + cy, a0[2] + cz].map(fmt).join(', ')}`,
          idx,
        ),
      ];
    },
  },
  {
    name: 'Plane through 3 points',
    category: 'Vectors, Lines & Planes',
    inputs: [
      { label: 'Point A', accept: ['Point'] },
      { label: 'Point B', accept: ['Point'] },
      { label: 'Point C', accept: ['Point'] },
    ],
    guide: 'Select three non-collinear 3D points to construct the plane passing through them.',
    build: ([pa, pb, pc], _params, c, idx) => {
      const a = pt3(pa, c),
        b = pt3(pb, c),
        cc = pt3(pc, c);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = cc[0] - a[0], vy = cc[1] - a[1], vz = cc[2] - a[2];
      const A = uy * vz - uz * vy;
      const B = uz * vx - ux * vz;
      const C = ux * vy - uy * vx;
      if (Math.hypot(A, B, C) < 1e-8) throw Error('Choose three non-collinear points.');
      const D = A * a[0] + B * a[1] + C * a[2];
      return [makeObj('Plane', `Plane(${pa.name},${pb.name},${pc.name})`, `${fmt(A)}, ${fmt(B)}, ${fmt(C)}, ${fmt(D)}`, idx)];
    },
  },
  {
    name: 'Perpendicular line to plane',
    category: 'Vectors, Lines & Planes',
    inputs: [
      { label: 'Point', accept: ['Point'] },
      { label: 'Plane', accept: ['Plane'] },
    ],
    guide: 'Constructs a 3D line through the point perpendicular to the plane.',
    build: ([pt, pln], _params, c, idx) => {
      const p = pt3(pt, c);
      const [A, B, C] = plane4(pln, c);
      const len = Math.hypot(A, B, C);
      const q = [p[0] + A / len, p[1] + B / len, p[2] + C / len];
      return [makeObj('Line', `Normal(${pt.name})`, `${p.map(fmt).join(', ')}; ${q.map(fmt).join(', ')}`, idx)];
    },
  },
  {
    name: 'Tangent plane',
    category: 'Vectors, Lines & Planes',
    inputs: [{ label: 'Surface', accept: ['Surface'] }],
    params: [
      { label: 'x0', defaultValue: '0' },
      { label: 'y0', defaultValue: '0' },
    ],
    guide: 'Computes the tangent plane to z = f(x, y) at (x0, y0).',
    build: ([surf], params, c, idx) => {
      const f = compile(
        surf.formula.replace(/^\s*(?:z|[a-zA-Z]\w*\s*\(\s*x\s*,\s*y\s*\))\s*=/, ''),
        c,
        'xy',
      );
      const x0 = compile(params[0] || '0', c)(0, 0);
      const y0 = compile(params[1] || '0', c)(0, 0);
      const z0 = f(x0, y0);
      const h = 1e-4;
      const fx = (f(x0 + h, y0) - f(x0 - h, y0)) / (2 * h);
      const fy = (f(x0, y0 + h) - f(x0, y0 - h)) / (2 * h);
      if (![z0, fx, fy].every(Number.isFinite)) throw Error('Surface is undefined at (x0, y0).');
      // fx*(x - x0) + fy*(y - y0) - (z - z0) = 0  =>  fx*x + fy*y - 1*z = fx*x0 + fy*y0 - z0
      const D = fx * x0 + fy * y0 - z0;
      return [makeObj('Plane', `Tangent(${surf.name})`, `${fmt(fx)}, ${fmt(fy)}, -1, ${fmt(D)}`, idx)];
    },
  },

  // Solids & Surfaces
  {
    name: 'Sphere (center & point)',
    category: 'Solids & Surfaces',
    inputs: [
      { label: 'Center point', accept: ['Point'] },
      { label: 'Point on surface', accept: ['Point'] },
    ],
    guide: 'Select a center point and a point on the sphere surface.',
    build: ([pc, ps], _params, c, idx) => {
      const a = pt3(pc, c),
        b = pt3(ps, c);
      const r = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (r <= 1e-7) throw Error('Choose two distinct points.');
      return [makeObj('Sphere', `Sphere(${pc.name})`, `${a.map(fmt).join(', ')}, ${fmt(r)}`, idx)];
    },
  },
  {
    name: 'Torus',
    category: 'Solids & Surfaces',
    inputs: [],
    params: [
      { label: 'Major radius R', defaultValue: '3' },
      { label: 'Minor radius r', defaultValue: '1' },
    ],
    guide: 'Creates a 3D parametric torus with major radius R and tube radius r.',
    build: (_inputs, params, c, idx) => {
      const R = compile(params[0] || '3', c)(0, 0);
      const r = compile(params[1] || '1', c)(0, 0);
      if (!(R > 0 && r > 0)) throw Error('Radii must be positive.');
      return [
        makeObj(
          'Parametric',
          'Torus',
          `(${fmt(R)} + ${fmt(r)}*cos(v))*cos(u); (${fmt(R)} + ${fmt(r)}*cos(v))*sin(u); ${fmt(r)}*sin(v)`,
          idx,
          '0, 2*pi, 0, 2*pi',
        ),
      ];
    },
  },
  {
    name: 'Cone',
    category: 'Solids & Surfaces',
    inputs: [],
    params: [
      { label: 'Radius', defaultValue: '3' },
      { label: 'Height', defaultValue: '4' },
    ],
    guide: 'Creates a 3D parametric cone of given radius and height.',
    build: (_inputs, params, c, idx) => {
      const R = compile(params[0] || '3', c)(0, 0);
      const H = compile(params[1] || '4', c)(0, 0);
      if (!(R > 0 && H !== 0)) throw Error('Enter positive radius and nonzero height.');
      return [
        makeObj(
          'Parametric',
          'Cone',
          `${fmt(R)}*(1 - v)*cos(u); ${fmt(R)}*(1 - v)*sin(u); ${fmt(H)}*v`,
          idx,
          '0, 2*pi, 0, 1',
        ),
      ];
    },
  },
  {
    name: 'Cylinder',
    category: 'Solids & Surfaces',
    inputs: [],
    params: [
      { label: 'Radius', defaultValue: '2' },
      { label: 'Height', defaultValue: '4' },
    ],
    guide: 'Creates a 3D parametric cylinder of given radius and height.',
    build: (_inputs, params, c, idx) => {
      const R = compile(params[0] || '2', c)(0, 0);
      const H = compile(params[1] || '4', c)(0, 0);
      if (!(R > 0 && H !== 0)) throw Error('Enter positive radius and nonzero height.');
      return [
        makeObj(
          'Parametric',
          'Cylinder',
          `${fmt(R)}*cos(u); ${fmt(R)}*sin(u); ${fmt(H)}*v`,
          idx,
          `0, 2*pi, ${fmt(-0.5)}, ${fmt(0.5)}`,
        ),
      ];
    },
  },

  // Measurements & Calculus
  {
    name: 'Distance (3D)',
    category: 'Measurements & Calculus',
    inputs: [
      { label: 'Point 1', accept: ['Point'] },
      { label: 'Point 2', accept: ['Point'] },
    ],
    guide: 'Calculates the Euclidean distance between two 3D points.',
    build: ([p1, p2], _params, c, idx) => {
      const a = pt3(p1, c),
        b = pt3(p2, c);
      const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      return [
        makeObj(
          'Label',
          `d(${p1.name},${p2.name}) = ${fmt(d)}`,
          `${fmt((a[0] + b[0]) / 2)}, ${fmt((a[1] + b[1]) / 2)}, ${fmt((a[2] + b[2]) / 2)}`,
          idx,
        ),
      ];
    },
  },
  {
    name: 'Point-to-plane distance',
    category: 'Measurements & Calculus',
    inputs: [
      { label: 'Point', accept: ['Point'] },
      { label: 'Plane', accept: ['Plane'] },
    ],
    guide: 'Calculates the shortest perpendicular distance from a point to a plane.',
    build: ([pt, pln], _params, c, idx) => {
      const p = pt3(pt, c);
      const [A, B, C, D] = plane4(pln, c);
      const d = Math.abs(A * p[0] + B * p[1] + C * p[2] - D) / Math.hypot(A, B, C);
      return [makeObj('Label', `d(${pt.name}, ${pln.name}) = ${fmt(d)}`, p.map(fmt).join(', '), idx)];
    },
  },
  {
    name: 'Angle (3D vectors)',
    category: 'Measurements & Calculus',
    inputs: [
      { label: 'Vector 1', accept: ['Vector'] },
      { label: 'Vector 2', accept: ['Vector'] },
    ],
    guide: 'Calculates the angle in degrees between two 3D vectors.',
    build: ([v1, v2], _params, c, idx) => {
      const [a0, a1] = linear3(v1, c);
      const [b0, b1] = linear3(v2, c);
      const ux = a1[0] - a0[0], uy = a1[1] - a0[1], uz = a1[2] - a0[2];
      const vx = b1[0] - b0[0], vy = b1[1] - b0[1], vz = b1[2] - b0[2];
      const lu = Math.hypot(ux, uy, uz),
        lv = Math.hypot(vx, vy, vz);
      if (lu < 1e-9 || lv < 1e-9) throw Error('Vectors must be nonzero.');
      const cosT = Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / (lu * lv)));
      const deg = (Math.acos(cosT) * 180) / Math.PI;
      return [makeObj('Label', `∠(${v1.name}, ${v2.name}) = ${fmt(deg)}°`, a0.map(fmt).join(', '), idx)];
    },
  },
  {
    name: 'Volume under surface',
    category: 'Measurements & Calculus',
    inputs: [{ label: 'Surface', accept: ['Surface'] }],
    guide: 'Numerically integrates ∬ f(x, y) dx dy over the surface domain.',
    build: ([surf], _params, c, idx) => {
      const f = compile(
        surf.formula.replace(/^\s*(?:z|[a-zA-Z]\w*\s*\(\s*x\s*,\s*y\s*\))\s*=/, ''),
        c,
        'xy',
      );
      const [x0, x1, y0, y1] = nums(surf.domain, c);
      if (!(x0 < x1 && y0 < y1)) throw Error('Invalid surface bounds.');
      const N = 40;
      const dx = (x1 - x0) / N,
        dy = (y1 - y0) / N;
      let sum = 0;
      for (let i = 0; i < N; i++) {
        const x = x0 + (i + 0.5) * dx;
        for (let j = 0; j < N; j++) {
          const v = f(x, y0 + (j + 0.5) * dy);
          if (Number.isFinite(v)) sum += v;
        }
      }
      const vol = sum * dx * dy;
      return [makeObj('Label', `Vol(${surf.name}) ≈ ${fmt(vol)}`, `${fmt((x0 + x1) / 2)}, ${fmt((y0 + y1) / 2)}, 0`, idx)];
    },
  },
];

export const TOOL_CATEGORIES_3D = [
  'Points & Intersections',
  'Vectors, Lines & Planes',
  'Solids & Surfaces',
  'Measurements & Calculus',
] as const;
