// Marching Tetrahedra isosurface extractor for 3D implicit equations F(x, y, z) = 0.

export type Vec3 = [number, number, number];

// 5-tetrahedra decomposition of a unit cube (corners 0..7)
const CUBE_CORNERS: Vec3[] = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
];

const TET_EVEN: [number, number, number, number][] = [
  [0, 1, 3, 4],
  [1, 2, 3, 6],
  [1, 4, 5, 6],
  [3, 4, 6, 7],
  [1, 3, 4, 6],
];

const TET_ODD: [number, number, number, number][] = [
  [0, 1, 2, 5],
  [0, 2, 3, 7],
  [0, 4, 5, 7],
  [2, 5, 6, 7],
  [0, 2, 5, 7],
];

function interp(p1: Vec3, p2: Vec3, v1: number, v2: number): Vec3 {
  const denom = v2 - v1;
  const t = Math.abs(denom) < 1e-12 ? 0.5 : Math.max(0, Math.min(1, -v1 / denom));
  return [
    p1[0] + t * (p2[0] - p1[0]),
    p1[1] + t * (p2[1] - p1[1]),
    p1[2] + t * (p2[2] - p1[2]),
  ];
}

const meshCache = new Map<string, Vec3[][]>();

export function extractImplicit3DMesh(
  fn: (x: number, y: number, z: number) => number,
  bounds: [number, number, number, number, number, number],
  resolution: number,
  cacheKey?: string,
): Vec3[][] {
  if (cacheKey) {
    const hit = meshCache.get(cacheKey);
    if (hit) return hit;
  }
  const [xMin, xMax, yMin, yMax, zMin, zMax] = bounds;
  // Keep default 28 fast while letting higher Detail options (up to 200) produce ultra-smooth WebGL surfaces
  const n = Math.max(10, Math.min(68, Math.round(resolution * 0.5)));
  const dx = (xMax - xMin) / n;
  const dy = (yMax - yMin) / n;
  const dz = (zMax - zMin) / n;

  const strideY = n + 1;
  const strideZ = (n + 1) * (n + 1);
  const vals = new Float64Array((n + 1) * strideZ);

  for (let iz = 0; iz <= n; iz++) {
    const z = zMin + iz * dz;
    for (let iy = 0; iy <= n; iy++) {
      const y = yMin + iy * dy;
      const base = iz * strideZ + iy * strideY;
      for (let ix = 0; ix <= n; ix++) {
        const x = xMin + ix * dx;
        const v = fn(x, y, z);
        vals[base + ix] = Number.isFinite(v) ? v : Number.NaN;
      }
    }
  }

  const tris: Vec3[][] = [];
  const cornerPos: Vec3[] = new Array(8);
  const cornerVal = new Float64Array(8);

  for (let iz = 0; iz < n; iz++) {
    const z0 = zMin + iz * dz;
    for (let iy = 0; iy < n; iy++) {
      const y0 = yMin + iy * dy;
      for (let ix = 0; ix < n; ix++) {
        const x0 = xMin + ix * dx;
        let hasNaN = false;
        let hasNeg = false;
        let hasPos = false;

        for (let c = 0; c < 8; c++) {
          const [ox, oy, oz] = CUBE_CORNERS[c];
          const v = vals[(iz + oz) * strideZ + (iy + oy) * strideY + (ix + ox)];
          if (!Number.isFinite(v)) {
            hasNaN = true;
            break;
          }
          cornerVal[c] = v;
          if (v < 0) hasNeg = true;
          else if (v > 0) hasPos = true;
          else {
            hasNeg = true;
            hasPos = true;
          }
          cornerPos[c] = [x0 + ox * dx, y0 + oy * dy, z0 + oz * dz];
        }
        if (hasNaN || !hasNeg || !hasPos) continue;

        const tets = (ix + iy + iz) & 1 ? TET_ODD : TET_EVEN;
        for (let t = 0; t < 5; t++) {
          const tet = tets[t];
          const neg: number[] = [];
          const pos: number[] = [];
          for (let k = 0; k < 4; k++) {
            const idx = tet[k];
            if (cornerVal[idx] < 0) neg.push(idx);
            else pos.push(idx);
          }
          if (neg.length === 0 || pos.length === 0) continue;

          if (neg.length === 1) {
            const a = neg[0];
            tris.push([
              interp(cornerPos[a], cornerPos[pos[0]], cornerVal[a], cornerVal[pos[0]]),
              interp(cornerPos[a], cornerPos[pos[1]], cornerVal[a], cornerVal[pos[1]]),
              interp(cornerPos[a], cornerPos[pos[2]], cornerVal[a], cornerVal[pos[2]]),
            ]);
          } else if (pos.length === 1) {
            const a = pos[0];
            tris.push([
              interp(cornerPos[a], cornerPos[neg[0]], cornerVal[a], cornerVal[neg[0]]),
              interp(cornerPos[a], cornerPos[neg[1]], cornerVal[a], cornerVal[neg[1]]),
              interp(cornerPos[a], cornerPos[neg[2]], cornerVal[a], cornerVal[neg[2]]),
            ]);
          } else {
            // 2 vs 2 -> quad split into 2 triangles
            const a0 = neg[0],
              a1 = neg[1],
              b0 = pos[0],
              b1 = pos[1];
            const p0 = interp(cornerPos[a0], cornerPos[b0], cornerVal[a0], cornerVal[b0]);
            const p1 = interp(cornerPos[a0], cornerPos[b1], cornerVal[a0], cornerVal[b1]);
            const p2 = interp(cornerPos[a1], cornerPos[b1], cornerVal[a1], cornerVal[b1]);
            const p3 = interp(cornerPos[a1], cornerPos[b0], cornerVal[a1], cornerVal[b0]);
            tris.push([p0, p1, p2], [p0, p2, p3]);
          }
        }
      }
    }
  }

  if (cacheKey) {
    if (meshCache.size >= 32) {
      const first = meshCache.keys().next().value;
      if (first !== undefined) meshCache.delete(first);
    }
    meshCache.set(cacheKey, tris);
  }
  return tris;
}
