import { compile } from './graphMath';
import { extractImplicit3DMesh } from './implicit3d';
import type { GraphObject, Scene } from './graphProject';

interface MeshBuffers {
  triPos: WebGLBuffer;
  triNorm: WebGLBuffer;
  triCount: number;
  linePos: WebGLBuffer;
  lineCount: number;
  color: [number, number, number];
  opacity: number;
  translucent: boolean;
  lighting: boolean;
  meshStyle: string;
  contourPalette: number;
  contourLineContrast: number;
  zMin: number;
  zMax: number;
}

const VERT_SRC = `#version 300 es
precision highp float;
in vec3 aPos;
in vec3 aNorm;
uniform float uYaw;
uniform float uPitch;
uniform vec2 uCenter;
uniform float uScale;
uniform float uScaleY;
uniform vec2 uViewport;
uniform float uDepthRange;
out vec3 vNorm;
out float vZ;
void main() {
  float cy = cos(uYaw), sy = sin(uYaw);
  float cp = cos(uPitch), sp = sin(uPitch);

  float u = cy * aPos.x - sy * aPos.y;
  float t = sy * aPos.x + cy * aPos.y;
  float h = sp * t + cp * aPos.z;
  float depth = -cp * t + sp * aPos.z;

  float nu = cy * aNorm.x - sy * aNorm.y;
  float nt = sy * aNorm.x + cy * aNorm.y;
  float nh = sp * nt + cp * aNorm.z;
  float nd = -cp * nt + sp * aNorm.z;
  vNorm = vec3(nu, nh, nd);
  vZ = aPos.z;

  float ndcX = ((u - uCenter.x) * uScale) / (uViewport.x * 0.5);
  float ndcY = ((h - uCenter.y) * uScaleY) / (uViewport.y * 0.5);
  float ndcZ = clamp(-depth / uDepthRange, -0.999, 0.999);
  gl_Position = vec4(ndcX, ndcY, ndcZ, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec3 vNorm;
in float vZ;
uniform vec3 uColor;
uniform float uAlpha;
uniform int uLighting;
uniform int uContour;
uniform int uContourPalette;
uniform vec2 uZRange;
out vec4 outColor;

vec3 ramp5(float b, vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec3 c4) {
  float s = b * 4.0;
  if (s < 1.0) return mix(c0, c1, s);
  if (s < 2.0) return mix(c1, c2, s - 1.0);
  if (s < 3.0) return mix(c2, c3, s - 2.0);
  return mix(c3, c4, s - 3.0);
}

vec3 contourPalette(float t, int scheme) {
  float b = floor(clamp(t, 0.0, 0.9999) * 16.0) / 15.0;
  if (scheme == 1) {
    // Viridis
    return ramp5(b, vec3(0.27, 0.00, 0.33), vec3(0.23, 0.32, 0.55), vec3(0.13, 0.57, 0.55), vec3(0.37, 0.79, 0.38), vec3(0.99, 0.91, 0.15));
  }
  if (scheme == 2) {
    // Plasma
    return ramp5(b, vec3(0.05, 0.03, 0.53), vec3(0.49, 0.01, 0.66), vec3(0.80, 0.28, 0.47), vec3(0.97, 0.58, 0.25), vec3(0.94, 0.98, 0.13));
  }
  if (scheme == 3) {
    // Ocean
    return ramp5(b, vec3(0.03, 0.11, 0.29), vec3(0.05, 0.29, 0.55), vec3(0.06, 0.53, 0.73), vec3(0.20, 0.78, 0.80), vec3(0.82, 0.96, 0.98));
  }
  if (scheme == 4) {
    // Fire
    return ramp5(b, vec3(0.16, 0.02, 0.02), vec3(0.58, 0.06, 0.04), vec3(0.88, 0.26, 0.06), vec3(0.98, 0.64, 0.10), vec3(1.00, 0.96, 0.65));
  }
  if (scheme == 5) {
    // Monochrome
    return mix(vec3(0.14, 0.17, 0.22), vec3(0.93, 0.95, 0.98), b);
  }
  // Rainbow (default)
  vec3 c0 = vec3(0.42, 0.12, 0.69);
  vec3 c1 = vec3(0.11, 0.31, 0.85);
  vec3 c2 = vec3(0.03, 0.71, 0.85);
  vec3 c3 = vec3(0.13, 0.77, 0.37);
  vec3 c4 = vec3(0.98, 0.80, 0.08);
  vec3 c5 = vec3(0.98, 0.45, 0.09);
  vec3 c6 = vec3(0.86, 0.15, 0.15);
  float s = b * 6.0;
  if (s < 1.0) return mix(c0, c1, s);
  if (s < 2.0) return mix(c1, c2, s - 1.0);
  if (s < 3.0) return mix(c2, c3, s - 2.0);
  if (s < 4.0) return mix(c3, c4, s - 3.0);
  if (s < 5.0) return mix(c4, c5, s - 4.0);
  return mix(c5, c6, s - 5.0);
}

void main() {
  vec3 baseColor = uColor;
  if (uContour == 1) {
    float span = max(0.0001, uZRange.y - uZRange.x);
    float t = (vZ - uZRange.x) / span;
    baseColor = contourPalette(t, uContourPalette);
  }
  if (uLighting == 0) {
    outColor = vec4(baseColor, uAlpha);
    return;
  }
  vec3 N = normalize(vNorm);
  if (N.z < 0.0) N = -N;
  vec3 L = normalize(vec3(-0.48, 0.56, 0.67));
  float diff = max(0.0, dot(N, L));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(0.0, dot(N, H)), 28.0) * (uContour == 1 ? 0.25 : 0.52);
  float rim = (1.0 - N.z) * 0.08;
  float shade = (uContour == 1 ? 0.34 : 0.24) + diff * (uContour == 1 ? 0.64 : 0.72) + rim;
  vec3 col = clamp(baseColor * shade + vec3(spec), 0.0, 1.0);
  outColor = vec4(col, uAlpha);
}`;

const LINE_VERT_SRC = `#version 300 es
precision highp float;
in vec3 aPos;
uniform float uYaw;
uniform float uPitch;
uniform vec2 uCenter;
uniform float uScale;
uniform float uScaleY;
uniform vec2 uViewport;
uniform float uDepthRange;
void main() {
  float cy = cos(uYaw), sy = sin(uYaw);
  float cp = cos(uPitch), sp = sin(uPitch);
  float u = cy * aPos.x - sy * aPos.y;
  float t = sy * aPos.x + cy * aPos.y;
  float h = sp * t + cp * aPos.z;
  float depth = -cp * t + sp * aPos.z;
  float ndcX = ((u - uCenter.x) * uScale) / (uViewport.x * 0.5);
  float ndcY = ((h - uCenter.y) * uScaleY) / (uViewport.y * 0.5);
  float ndcZ = clamp(-depth / uDepthRange - 0.001, -0.999, 0.999);
  gl_Position = vec4(ndcX, ndcY, ndcZ, 1.0);
}`;

const LINE_FRAG_SRC = `#version 300 es
precision highp float;
uniform vec3 uColor;
uniform float uAlpha;
out vec4 outColor;
void main() {
  outColor = vec4(uColor, uAlpha);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw Error('WebGL shader create failed');
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw Error(log || 'WebGL shader compile failed');
  }
  return s;
}

function linkProgram(gl: WebGL2RenderingContext, vSrc: string, fSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fSrc);
  const prog = gl.createProgram();
  if (!prog) throw Error('WebGL program create failed');
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw Error(log || 'WebGL program link failed');
  }
  return prog;
}

function parseHexRgb(hex: string): [number, number, number] {
  const m = /^#([a-f0-9]{2})([a-f0-9]{2})([a-f0-9]{2})$/i.exec(hex.trim());
  if (!m) return [40 / 255, 96 / 255, 206 / 255];
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
}

function parseValues(source: string, constants: Record<string, number>): number[] {
  return source
    .split(/[;,]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => compile(s, constants)(0, 0));
}

function isParametricSurface3D(o: GraphObject): boolean {
  if (o.kind !== 'Parametric') return false;
  const domParts = o.domain.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  return domParts.length === 4 || /\b[uv]\b/.test(o.formula);
}
function isSliced(pts: number[][], sliceAxis: string): boolean {
  if (sliceAxis !== 'x' && sliceAxis !== 'y' && sliceAxis !== 'z') return false;
  const idx = sliceAxis === 'x' ? 0 : sliceAxis === 'y' ? 1 : 2;
  let sum = 0;
  for (const p of pts) sum += p[idx];
  return sum / pts.length > 0;
}

function triNormal(a: number[], b: number[], c: number[]): [number, number, number] {
  const ux = b[0] - a[0],
    uy = b[1] - a[1],
    uz = b[2] - a[2];
  const vx = c[0] - a[0],
    vy = c[1] - a[1],
    vz = c[2] - a[2];
  const nx = uy * vz - uz * vy,
    ny = uz * vx - ux * vz,
    nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function extractContours(tris: number[][][], levels = 14): number[] {
  let zMin = Infinity,
    zMax = -Infinity;
  for (const tri of tris) {
    for (const p of tri) {
      if (p[2] < zMin) zMin = p[2];
      if (p[2] > zMax) zMax = p[2];
    }
  }
  if (!Number.isFinite(zMin) || !Number.isFinite(zMax) || zMax - zMin < 1e-8) return [];
  const step = (zMax - zMin) / levels;
  const out: number[] = [];

  for (let k = 0; k < levels; k++) {
    const level = zMin + (k + 0.5) * step;
    for (const tri of tris) {
      const [a, b, c] = tri;
      const za = a[2] - level,
        zb = b[2] - level,
        zc = c[2] - level;
      if ((za < 0 && zb < 0 && zc < 0) || (za > 0 && zb > 0 && zc > 0)) continue;
      const pts: number[][] = [];
      const edges: [number[], number[], number, number][] = [
        [a, b, za, zb],
        [b, c, zb, zc],
        [c, a, zc, za],
      ];
      for (const [p1, p2, d1, d2] of edges) {
        if ((d1 < 0 && d2 >= 0) || (d1 >= 0 && d2 < 0)) {
          const t = Math.abs(d2 - d1) < 1e-12 ? 0.5 : -d1 / (d2 - d1);
          pts.push([
            p1[0] + t * (p2[0] - p1[0]),
            p1[1] + t * (p2[1] - p1[1]),
            p1[2] + t * (p2[2] - p1[2]),
          ]);
        }
      }
      if (pts.length >= 2) {
        out.push(pts[0][0], pts[0][1], pts[0][2], pts[1][0], pts[1][1], pts[1][2]);
      }
    }
  }
  return out;
}

export class WebGL3DRenderer {
  private gl: WebGL2RenderingContext;
  private triProg: WebGLProgram;
  private lineProg: WebGLProgram;
  private cache = new Map<string, { key: string; buf: MeshBuffers }>();

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      depth: true,
      preserveDrawingBuffer: false,
    });
    if (!gl) throw Error('WebGL2 unavailable');
    this.gl = gl;
    this.triProg = linkProgram(gl, VERT_SRC, FRAG_SRC);
    this.lineProg = linkProgram(gl, LINE_VERT_SRC, LINE_FRAG_SRC);
  }

  private buildMesh(o: GraphObject, constants: Record<string, number>): MeshBuffers | null {
    const { kind, formula } = o;
    const tris: number[][][] = [];
    const lines: number[] = [];
    const isContour = o.mesh === 'Contour';
    const wantLines = o.mesh === 'Wireframe' || o.mesh === 'Shaded';

    try {
      if (kind === 'Implicit') {
        const sides = formula.split('=');
        if (sides.length > 2) return null;
        const expr = sides.length === 2 ? `(${sides[0]})-(${sides[1]})` : formula;
        const f = compile(expr, constants, 'xyz');
        const rawBounds = o.domain.trim() ? parseValues(o.domain, constants) : [-4, 4, -4, 4, -4, 4];
        const bounds: [number, number, number, number, number, number] =
          rawBounds.length === 2 && rawBounds[0] < rawBounds[1]
            ? [rawBounds[0], rawBounds[1], rawBounds[0], rawBounds[1], rawBounds[0], rawBounds[1]]
            : rawBounds.length === 6 &&
                rawBounds[0] < rawBounds[1] &&
                rawBounds[2] < rawBounds[3] &&
                rawBounds[4] < rawBounds[5]
              ? [rawBounds[0], rawBounds[1], rawBounds[2], rawBounds[3], rawBounds[4], rawBounds[5]]
              : [-4, 4, -4, 4, -4, 4];
        const key = `${formula}|${bounds.join(',')}|${o.resolution}|${JSON.stringify(constants)}`;
        const rawTris = extractImplicit3DMesh((x, y, z) => f(x, y, z), bounds, o.resolution, key);
        for (const t of rawTris) {
          if (isSliced(t, o.sliceAxis)) continue;
          tris.push(t);
          if (wantLines) {
            lines.push(
              t[0][0], t[0][1], t[0][2], t[1][0], t[1][1], t[1][2],
              t[1][0], t[1][1], t[1][2], t[2][0], t[2][1], t[2][2],
              t[2][0], t[2][1], t[2][2], t[0][0], t[0][1], t[0][2],
            );
          }
        }
      } else if (kind === 'Surface' || kind === 'Plane' || kind === 'Sphere' || isParametricSurface3D(o)) {
        let sample: (u: number, t: number) => number[];
        if (kind === 'Parametric') {
          const parts = formula
            .split(';')
            .map((s) => s.trim().replace(/^\s*[xyz]\s*=/i, ''))
            .filter(Boolean);
          if (parts.length !== 3) return null;
          const fx = compile(parts[0], constants, 'uv');
          const fy = compile(parts[1], constants, 'uv');
          const fz = compile(parts[2], constants, 'uv');
          const bounds = o.domain.trim() ? parseValues(o.domain, constants) : [0, 2 * Math.PI, -1, 1];
          if (bounds.length !== 4 || !(bounds[0] < bounds[1] && bounds[2] < bounds[3])) return null;
          const [u0, u1, v0, v1] = bounds;
          sample = (s, t) => {
            const u = u0 + s * (u1 - u0),
              v = v0 + t * (v1 - v0);
            return [fx(u, v), fy(u, v), fz(u, v)];
          };
        } else if (kind === 'Surface') {
          const f = compile(
            formula.replace(/^\s*(?:z|[a-zA-Z]\w*\s*\(\s*x\s*,\s*y\s*\))\s*=/, ''),
            constants,
            'xy',
          );
          const [l, r, b, h, ...rest] = parseValues(o.domain, constants);
          if (!(l < r && b < h) || rest.length) return null;
          sample = (u, t) => {
            const x = l + u * (r - l),
              y = b + t * (h - b);
            return [x, y, f(x, y)];
          };
        } else {
          const a = parseValues(formula, constants);
          if (a.length !== 4) return null;
          if (kind === 'Sphere') {
            if (a[3] <= 0) return null;
            sample = (u, t) => {
              const lon = u * 2 * Math.PI,
                lat = (t - 0.5) * Math.PI,
                r = a[3] * Math.cos(lat);
              return [a[0] + r * Math.cos(lon), a[1] + r * Math.sin(lon), a[2] + a[3] * Math.sin(lat)];
            };
          } else {
            const k = a
              .slice(0, 3)
              .map(Math.abs)
              .indexOf(Math.max(...a.slice(0, 3).map(Math.abs)));
            if (!a[k]) return null;
            sample = (u, t) => {
              const p = [8 * u - 4, 8 * t - 4];
              p.splice(k, 0, 0);
              p[k] = (a[3] - p.reduce((sum, n, i) => sum + n * a[i], 0)) / a[k];
              return p;
            };
          }
        }
        const n = o.resolution;
        const grid = Array.from({ length: n + 1 }, (_, i) =>
          Array.from({ length: n + 1 }, (_, j) => sample(i / n, j / n)),
        );
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            const p0 = grid[i][j],
              p1 = grid[i + 1][j],
              p2 = grid[i + 1][j + 1],
              p3 = grid[i][j + 1];
            if (![p0, p1, p2, p3].every((p) => p.every(Number.isFinite))) continue;
            if (isSliced([p0, p1, p2, p3], o.sliceAxis)) continue;
            tris.push([p0, p1, p2], [p0, p2, p3]);
            if (wantLines) {
              lines.push(
                p0[0], p0[1], p0[2], p1[0], p1[1], p1[2],
                p1[0], p1[1], p1[2], p2[0], p2[1], p2[2],
                p2[0], p2[1], p2[2], p3[0], p3[1], p3[2],
                p3[0], p3[1], p3[2], p0[0], p0[1], p0[2],
              );
            }
          }
        }
      } else {
        return null;
      }
    } catch {
      return null;
    }

    if (isContour && tris.length > 0) {
      lines.push(...extractContours(tris, 16));
    }

    let zMin = Infinity;
    let zMax = -Infinity;
    const posArr = new Float32Array(tris.length * 9);
    const normArr = new Float32Array(tris.length * 9);
    for (let i = 0; i < tris.length; i++) {
      const [a, b, c] = tris[i];
      zMin = Math.min(zMin, a[2], b[2], c[2]);
      zMax = Math.max(zMax, a[2], b[2], c[2]);
      const n = triNormal(a, b, c);
      const base = i * 9;
      posArr[base] = a[0];
      posArr[base + 1] = a[1];
      posArr[base + 2] = a[2];
      posArr[base + 3] = b[0];
      posArr[base + 4] = b[1];
      posArr[base + 5] = b[2];
      posArr[base + 6] = c[0];
      posArr[base + 7] = c[1];
      posArr[base + 8] = c[2];
      for (let k = 0; k < 3; k++) {
        normArr[base + k * 3] = n[0];
        normArr[base + k * 3 + 1] = n[1];
        normArr[base + k * 3 + 2] = n[2];
      }
    }

    const gl = this.gl;
    const triPos = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, triPos);
    gl.bufferData(gl.ARRAY_BUFFER, posArr, gl.STATIC_DRAW);

    const triNorm = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, triNorm);
    gl.bufferData(gl.ARRAY_BUFFER, normArr, gl.STATIC_DRAW);

    const linePos = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, linePos);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lines), gl.STATIC_DRAW);

    const schemeIndex =
      ['Rainbow', 'Viridis', 'Plasma', 'Ocean', 'Fire', 'Monochrome'].indexOf(o.contourPalette);
    return {
      triPos,
      triNorm,
      triCount: tris.length * 3,
      linePos,
      lineCount: lines.length / 3,
      color: parseHexRgb(o.color),
      opacity: o.opacity / 100,
      translucent: o.translucent,
      lighting: o.lighting,
      meshStyle: o.mesh,
      contourPalette: schemeIndex >= 0 ? schemeIndex : 0,
      contourLineContrast: o.contourLineContrast / 100,
      zMin: Number.isFinite(zMin) ? zMin : -1,
      zMax: Number.isFinite(zMax) ? zMax : 1,
    };
  }

  private freeBuffer(buf: MeshBuffers) {
    this.gl.deleteBuffer(buf.triPos);
    this.gl.deleteBuffer(buf.triNorm);
    this.gl.deleteBuffer(buf.linePos);
  }

  render(scene: Scene, W: number, H: number, scale: number, scaleY: number) {
    const gl = this.gl;
    const canvas = gl.canvas as HTMLCanvasElement;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const constants = Object.fromEntries(Object.entries(scene.sliders).map(([k, s]) => [k, s.value]));
    const constStr = JSON.stringify(constants);
    const activeIds = new Set<string>();
    const meshes: MeshBuffers[] = [];

    for (const o of scene.objects) {
      if (
        !o.visible ||
        (!['Surface', 'Plane', 'Sphere', 'Implicit'].includes(o.kind) && !isParametricSurface3D(o))
      )
        continue;
      activeIds.add(o.id);
      const key = `${o.kind}|${o.formula}|${o.domain}|${o.resolution}|${o.sliceAxis}|${o.mesh}|${o.contourPalette}|${o.contourLineContrast}|${o.color}|${o.opacity}|${o.translucent}|${o.lighting}|${constStr}`;
      const cached = this.cache.get(o.id);
      let buf: MeshBuffers | null = null;
      if (cached && cached.key === key) {
        buf = cached.buf;
      } else {
        if (cached) this.freeBuffer(cached.buf);
        buf = this.buildMesh(o, constants);
        if (buf) this.cache.set(o.id, { key, buf });
        else this.cache.delete(o.id);
      }
      if (buf) meshes.push(buf);
    }

    for (const [id, entry] of this.cache) {
      if (!activeIds.has(id)) {
        this.freeBuffer(entry.buf);
        this.cache.delete(id);
      }
    }

    if (!meshes.length) return;

    const { yaw, pitch, x: vx, y: vy, span } = scene.view;
    const depthRange = Math.max(20, span * 2.5);

    const drawPass = (translucentPass: boolean) => {
      gl.depthMask(!translucentPass);
      for (const m of meshes) {
        const isTrans = m.translucent || m.opacity < 0.99;
        if (isTrans !== translucentPass) continue;

        if (m.triCount > 0 && m.meshStyle !== 'Wireframe') {
          gl.useProgram(this.triProg);
          gl.uniform1f(gl.getUniformLocation(this.triProg, 'uYaw'), yaw);
          gl.uniform1f(gl.getUniformLocation(this.triProg, 'uPitch'), pitch);
          gl.uniform2f(gl.getUniformLocation(this.triProg, 'uCenter'), vx, vy);
          gl.uniform1f(gl.getUniformLocation(this.triProg, 'uScale'), scale);
          gl.uniform1f(gl.getUniformLocation(this.triProg, 'uScaleY'), scaleY);
          gl.uniform2f(gl.getUniformLocation(this.triProg, 'uViewport'), W, H);
          gl.uniform1f(gl.getUniformLocation(this.triProg, 'uDepthRange'), depthRange);
          gl.uniform3fv(gl.getUniformLocation(this.triProg, 'uColor'), m.color);
          const alpha = m.opacity * (m.translucent ? 0.62 : 1);
          gl.uniform1f(gl.getUniformLocation(this.triProg, 'uAlpha'), alpha);
          gl.uniform1i(gl.getUniformLocation(this.triProg, 'uLighting'), m.lighting ? 1 : 0);
          gl.uniform1i(gl.getUniformLocation(this.triProg, 'uContour'), m.meshStyle === 'Contour' ? 1 : 0);
          gl.uniform1i(gl.getUniformLocation(this.triProg, 'uContourPalette'), m.contourPalette);
          gl.uniform2f(gl.getUniformLocation(this.triProg, 'uZRange'), m.zMin, m.zMax);

          const posLoc = gl.getAttribLocation(this.triProg, 'aPos');
          gl.bindBuffer(gl.ARRAY_BUFFER, m.triPos);
          gl.enableVertexAttribArray(posLoc);
          gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 0, 0);

          const normLoc = gl.getAttribLocation(this.triProg, 'aNorm');
          gl.bindBuffer(gl.ARRAY_BUFFER, m.triNorm);
          gl.enableVertexAttribArray(normLoc);
          gl.vertexAttribPointer(normLoc, 3, gl.FLOAT, false, 0, 0);

          gl.drawArrays(gl.TRIANGLES, 0, m.triCount);
        }

        if (m.lineCount > 0 && m.meshStyle !== 'Solid') {
          gl.useProgram(this.lineProg);
          gl.uniform1f(gl.getUniformLocation(this.lineProg, 'uYaw'), yaw);
          gl.uniform1f(gl.getUniformLocation(this.lineProg, 'uPitch'), pitch);
          gl.uniform2f(gl.getUniformLocation(this.lineProg, 'uCenter'), vx, vy);
          gl.uniform1f(gl.getUniformLocation(this.lineProg, 'uScale'), scale);
          gl.uniform1f(gl.getUniformLocation(this.lineProg, 'uScaleY'), scaleY);
          gl.uniform2f(gl.getUniformLocation(this.lineProg, 'uViewport'), W, H);
          gl.uniform1f(gl.getUniformLocation(this.lineProg, 'uDepthRange'), depthRange);
          const contrast = m.contourLineContrast;
          const lineColor: [number, number, number] =
            m.meshStyle === 'Contour'
              ? [0.06 + (1 - contrast) * 0.22, 0.08 + (1 - contrast) * 0.22, 0.12 + (1 - contrast) * 0.22]
              : m.color;
          gl.uniform3fv(gl.getUniformLocation(this.lineProg, 'uColor'), lineColor);
          const lineAlpha = m.meshStyle === 'Contour' ? m.opacity * contrast : m.opacity * 0.45;
          gl.uniform1f(gl.getUniformLocation(this.lineProg, 'uAlpha'), lineAlpha);

          const posLoc = gl.getAttribLocation(this.lineProg, 'aPos');
          gl.bindBuffer(gl.ARRAY_BUFFER, m.linePos);
          gl.enableVertexAttribArray(posLoc);
          gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 0, 0);

          gl.drawArrays(gl.LINES, 0, m.lineCount);
        }
      }
    };

    drawPass(false);
    drawPass(true);
    gl.depthMask(true);
  }

  dispose() {
    for (const entry of this.cache.values()) this.freeBuffer(entry.buf);
    this.cache.clear();
    this.gl.deleteProgram(this.triProg);
    this.gl.deleteProgram(this.lineProg);
  }
}
