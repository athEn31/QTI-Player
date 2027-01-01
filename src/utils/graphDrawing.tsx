import { plotFrame } from './graphAxes';
import { cartesianAxes } from './cartesianAxes';
import { labelParts, decorations } from './graphLabels';
import type { typeset } from './graphMathTypeset';
import { curve, contour, contourField } from './graphCurves';
import { formatGeometry, legacyShape, objectFunctions, resolveGeometry } from './geometryScene';
import { accepts, conicCurves } from './geometryTools';
import { isLinear, sampleCurve, type Shape } from './geometryPrimitives';
import { createVirtualAxis, solveBoundedRegion, type ClipShape } from './graphRegions';
import type { ReactNode } from 'react';
import { compile } from './graphMath';
import { extractImplicit3DMesh } from './implicit3d';
import type { Scene, Mode, GraphObject } from './graphProject';

type Point = number[];
const xy = (p: Point) => p[0].toFixed(2) + ',' + p[1].toFixed(2);
const path = (points: Point[]) => 'M' + points.map(xy).join('L');
const valid = (p: Point) => p.every((n) => Number.isFinite(n) && Math.abs(n) < 1e8);

function parseHexColor(hex: string): [number, number, number] {
  const m = /^#([a-f0-9]{2})([a-f0-9]{2})([a-f0-9]{2})$/i.exec(hex.trim());
  if (!m) return [40, 96, 206];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

/**
 * Compute Blinn-Phong 3D shaded RGB color from camera-space polygon vertices [sx, sy, depth].
 */
function shadeFaceColor(
  baseHex: string,
  pts: Point[],
  scale: number,
  lighting: boolean,
): string {
  if (!lighting || pts.length < 3) return baseHex;
  const [r, g, b] = parseHexColor(baseHex);
  const p0 = pts[0],
    p1 = pts[1],
    p2 = pts[2];
  const ux = p1[0] - p0[0],
    uy = -(p1[1] - p0[1]),
    uz = (p1[2] - p0[2]) * scale;
  const vx = p2[0] - p0[0],
    vy = -(p2[1] - p0[1]),
    vz = (p2[2] - p0[2]) * scale;
  let nx = uy * vz - uz * vy,
    ny = uz * vx - ux * vz,
    nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-6) return baseHex;
  nx /= len;
  ny /= len;
  nz /= len;
  // Double-sided normal facing camera (+z)
  if (nz < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  // Key light from top-left-front
  const lx = -0.48,
    ly = 0.56,
    lz = 0.67;
  const diff = Math.max(0, nx * lx + ny * ly + nz * lz);
  // Half-vector between light L and view V=(0,0,1)
  const hx = lx,
    hy = ly,
    hz = lz + 1;
  const hLen = Math.hypot(hx, hy, hz) || 1;
  const spec = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hLen), 28) * 0.52;
  const rim = (1 - nz) * 0.08;
  const shade = 0.24 + diff * 0.72 + rim;
  const mix = (c: number) => Math.max(0, Math.min(255, Math.round(c * shade + 255 * spec)));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function isSlicedOut(worldPts: Point[], sliceAxis: string): boolean {
  if (sliceAxis !== 'x' && sliceAxis !== 'y' && sliceAxis !== 'z') return false;
  const idx = sliceAxis === 'x' ? 0 : sliceAxis === 'y' ? 1 : 2;
  const avg = worldPts.reduce((sum, p) => sum + p[idx], 0) / worldPts.length;
  return avg > 0;
}
export function draw(scene: Scene, mode: Mode, width = 800, height = 600, math?: typeof typeset, findIntersections = false) {
  const { view: v, objects, sliders } = scene;
  const constants = Object.fromEntries(Object.entries(sliders).map(([k, s]) => [k, s.value]));
  const three = mode === '3D';
  const frame = plotFrame(v, width, height, three);
  const { W, H, scale, scaleY, pad } = frame;
  const axes = three ? null : cartesianAxes(v, frame);
  const c = Math.cos(v.yaw),
    s = Math.sin(v.yaw),
    cp = Math.cos(v.pitch),
    sp = Math.sin(v.pitch);
  function project([x, y, z = 0]: Point) {
    const u = three ? c * x - s * y : x;
    const t = s * x + c * y;
    const h = three ? sp * t + cp * z : y;
    return [W / 2 + (u - v.x) * scale, H / 2 - (h - v.y) * scaleY, three ? -cp * t + sp * z : 0];
  }
  const grid: ReactNode[] = axes?.grid ?? [];
  const ticks: ReactNode[] = axes?.ticks ?? [];
  const step = 10 ** Math.floor(Math.log10(v.span / 10));
  const automatic = step * (v.span / step > 50 ? 5 : v.span / step > 22 ? 2 : 1);
  const tick = v.spacing > 0 && v.spacing * scale >= 8 ? v.spacing : automatic;

  const axisColors =
    three && v.coloredAxes ? ['#b43342', '#067956', '#2259a9'] : [v.axisColor, v.axisColor, v.axisColor];
  const size = v.span * 0.34;
  const origin = project([0, 0]);
  if (three)
    for (let axis = 0; axis < 3; axis++) {
      const center = 0;
      function pos(n: number, offset = 0) {
        return project(axis === 2 ? [0, 0, n] : axis ? [offset, n] : [n, offset]);
      }
      const color = axisColors[axis];
      if (v.grid && axis !== 2) {
        for (let i = Math.ceil((center - size) / tick); i <= (center + size) / tick; i++) {
          const n = i * tick;
          const base = three ? 0 : axis ? v.x : v.y;
          grid.push(
            <path
              key={axis + 'g' + i}
              d={path([pos(n, base - size), pos(n, base + size)])}
              stroke={v.gridColor}
            />,
          );
        }
      }
      if (!v.axes) continue;
      const end = pos(center + size);
      if (three && Math.hypot(end[0] - origin[0], end[1] - origin[1]) < 40) continue;
      grid.push(
        <path key={'axis' + axis} d={path([pos(center - size), end])} stroke={color} strokeWidth="1.6" />,
      );
      if (v.names) {
        const x = end[0] + 5,
          y = end[1] - 5;
        ticks.push(
          <text key={'name' + axis} x={x} y={y} textAnchor="start" fill={color} fontWeight="bold">
            {[v.xLabel, v.yLabel, v.zLabel][axis]}
          </text>,
        );
      }
      if (!v.numbers) continue;
      for (let i = Math.ceil((center - size) / tick); i <= (center + size) / tick; i++) {
        if (!i || i % Math.ceil((3 * v.tickSize) / (tick * scale)) || (three && i % 2)) continue;
        const [x, y] = pos(i * tick);
        // Leave space for the complete number at the edge of the exported viewport.
        const halfWidth = String(Number((i * tick).toPrecision(8))).length * 5;
        if (axis ? y < 10 || y > H - 10 : x < halfWidth || x > W - halfWidth) continue;
        ticks.push(
          <text
            key={axis + 't' + i}
            x={axis ? Math.min(W - 8, Math.max(50, (three ? x : origin[0]) - 8)) : x}
            y={axis ? y + 5 : Math.min(H - 6, Math.max(18, y + 20))}
            textAnchor={axis ? 'end' : 'middle'}
            fill={color}
            fontSize={v.tickSize}
          >
            {Number((i * tick).toPrecision(8))}
          </text>,
        );
      }
    }
  const labels: ReactNode[] = [];
  const errors = new Map<string, string>();
  const faces: { depth: number; el: ReactNode }[] = [];
  const customFns = objectFunctions(objects, constants);
  const bounds = { xMin: v.x - frame.xSpan / 2, xMax: v.x + frame.xSpan / 2,
    yMin: v.y - frame.ySpan / 2, yMax: v.y + frame.ySpan / 2 };
  const geometry = resolveGeometry(objects, constants, customFns, bounds);
  const geometryObjects = three ? objects : objects.map((o) => {
    if (['Construction', 'Segment', 'Midpoint'].includes(o.kind)) {
      const value = geometry.read(o.id).value;
      return value ? legacyShape(o, value) ?? o : o;
    }
    return o;
  });
  const descriptions = new Map<string, string>();

  function renderGeometry(shape: Shape, o: GraphObject): { body: ReactNode; anchor?: Point } {
    if (shape.kind === 'group') {
      const children = shape.shapes.map((child) => renderGeometry(child, o));
      return { body: children.map(({ body }, i) => <g key={i}>{body}</g>), anchor: children.find((child) => child.anchor)?.anchor };
    }
    if (shape.kind === 'circle' || shape.kind === 'point') {
      const p = project(shape.kind === 'point' ? shape.at : shape.center);
      const r = o.width + 3;
      const radius = shape.kind === 'circle' ? shape.radius : 0;
      return {
        anchor: p,
        body: shape.kind === 'point' && o.marker !== 'Dot' ? (
          <g transform={'translate(' + xy(p) + ')'}>
            {o.marker === 'Ring' ? <circle r={r} /> : o.marker === 'Cross' ? <path d={'M' + (-r) + ',' + (-r) + 'L' + r + ',' + r + 'M' + (-r) + ',' + r + 'L' + r + ',' + (-r)} />
              : <rect x={-r} y={-r} width={2*r} height={2*r} fill={o.color} transform={o.marker === 'Diamond' ? 'rotate(45)' : undefined} />}
          </g>
        ) : <ellipse cx={p[0]} cy={p[1]} rx={radius ? radius * scale : r} ry={radius ? radius * scaleY : r}
          fill={o.color} fillOpacity={radius ? o.fill / 100 : 1} />,
      };
    }
    if (isLinear(shape)) {
      const p = project(shape.a), q = project(shape.b);
      const dx = q[0] - p[0], dy = q[1] - p[1], length = Math.hypot(dx, dy);
      if (length < 1e-8) return { anchor: p, body: <circle cx={p[0]} cy={p[1]} r={o.width} fill={o.color} /> };
      let ends = [p, q];
      if (shape.kind === 'line' || shape.kind === 'ray') {
        const t = ((W / 2 - p[0]) * dx + (H / 2 - p[1]) * dy) / length ** 2;
        const radius = Math.hypot(W, H) / length;
        const at = (t: number) => [p[0] + t * dx, p[1] + t * dy];
        if (shape.kind === 'ray' && t + radius < 0) return { body: null };
        ends = [at(shape.kind === 'ray' ? Math.max(0, t - radius) : t - radius), at(t + radius)];
      }
      return { anchor: q, body: <>
        <path d={path(ends)} />
        {shape.kind === 'vector' && <path d="M-12 -5L0 0L-12 5Z" fill={o.color}
          transform={'translate(' + xy(q) + ') rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI) + ')'} />}
      </> };
    }
    if (shape.kind === 'result') {
      const anchor = shape.at ? project(shape.at) : undefined;
      return { anchor, body: anchor && <text x={anchor[0] + 8} y={anchor[1] - 8} fontSize={o.labelSize} fill={o.color} stroke="none">{formatGeometry(shape)}</text> };
    }
    if (shape.kind === 'implicit') {
      const plotted = contourField(shape.field, (x, y) => [v.x + (x-W/2)/scale, v.y - (y-H/2)/scaleY], W, H, shape.shaded);
      return { body: <>
        {shape.shaded && <path d={plotted.fill} fill={o.color} fillOpacity={o.fill / 100} stroke="none" />}
        <path d={plotted.d} strokeDasharray={shape.strict ? '6 4' : undefined} />
      </>, anchor: plotted.label };
    }
    const runs = shape.kind === 'paths' ? shape.paths
      : shape.kind === 'polygon' ? [shape.points]
        : shape.kind === 'curve' ? sampleCurve(shape, 512)
          : shape.kind === 'conic' ? conicCurves(shape, Math.hypot(v.x - shape.center[0], v.y - shape.center[1]) +
              Math.hypot(frame.xSpan, frame.ySpan)).flatMap((c) => sampleCurve(c, 512)) : [];
    const closed = shape.kind === 'polygon' || (shape.kind === 'paths' && shape.closed);
    const filled = shape.kind === 'polygon' || (shape.kind === 'paths' && shape.filled);
    const projected = runs.map((run) => run.map(project)).filter((run) => run.length && run.every(valid));
    return { anchor: projected[0]?.[0], body: <>
      <path d={projected.filter((run) => run.length > 1).map((run) => path(run) + (closed ? 'Z' : '')).join('')}
        fill={filled ? o.color : 'none'} fillRule="evenodd" fillOpacity={o.fill / 100} />
      {projected.filter((run) => run.length === 1).map(([[x, y]], i) =>
        <circle key={i} cx={x} cy={y} r={o.width + 2} fill={o.color} />)}
    </> };
  }

  function render(o: GraphObject) {
    const { kind, formula, color, width } = o;
    const dim = three ? 3 : 2;
    const isPoint = kind === 'Point' || kind === 'Dependent Point' || kind === 'Midpoint';
    const values = (source: string) => {
      const numbers = source
        .replace(/;\s*$/, '')
        .split(/[,;]/)
        .map((t) => compile(t, constants, '', customFns)(0, 0));
      if (!valid(numbers)) throw Error('Enter finite coordinates.');
      return numbers;
    };
    let body: ReactNode;
    let label: Point | undefined;
    let caption = o.labelText || o.name || o.kind;
    if (!three && (kind === 'Construction' || kind === 'Ray')) {
      const { value, error, state } = geometry.read(o.id);
      if (!value) throw Error(error);
      descriptions.set(o.id, formatGeometry(value) + (state === 'degenerate' ? ' (degenerate)' : ''));
      const rendered = renderGeometry(value, o);
      body = rendered.body;
      label = rendered.anchor;
      if (o.coordinates && value.kind === 'point') caption += ' ' + formatGeometry(value);
    } else if (kind === 'Label') {
      label = [W / 2, H / 2];
    } else if (kind === 'Intersection') {
      const { value, error } = geometry.read(o.id);
      if (!value) throw Error(error);
      const targetPts = value.kind === 'point' ? [value.at] : value.kind === 'group'
        ? value.shapes.flatMap((shape) => shape.kind === 'point' ? [shape.at] : []) : [];
      if (!targetPts.length) throw Error('No isolated intersection was found.');
      const firstProj = project(targetPts[0]);
      label = firstProj;
      if (targetPts.length === 1 && o.coordinates) {
        caption += ' (' + targetPts[0].map((n) => Number(n.toFixed(4))).join(', ') + ')';
      }
      body = (
        <>
          {targetPts.map((pt, i) => {
            const proj = project(pt);
            return (
              <ellipse
                key={i}
                cx={proj[0]}
                cy={proj[1]}
                rx={width + 3}
                ry={width + 3}
                fill={color}
                fillOpacity={1}
              />
            );
          })}
        </>
      );
    } else if (kind === 'Region') {
      if (three) return null;
      const [idsPart, seedPart] = formula.split('|');
      const parentIds = (idsPart || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const [sx, sy] = (seedPart || '').split(',').map(Number);
      if (!parentIds.length || !Number.isFinite(sx) || !Number.isFinite(sy)) return null;
      const axisX = createVirtualAxis('x');
      const axisY = createVirtualAxis('y');
      const parents: GraphObject[] = [];
      for (const pid of parentIds) {
        if (pid === '__axis_x__') parents.push(axisX);
        else if (pid === '__axis_y__') parents.push(axisY);
        else {
          const found = geometryObjects.find((item) => item.id === pid);
          if (!found) return null;
          parents.push(found);
        }
      }
      const search = o.domain ? values(o.domain) : [bounds.xMin, bounds.xMax, bounds.yMin, bounds.yMax];
      const solved = solveBoundedRegion(
        parents,
        [sx, sy],
        geometryObjects,
        constants,
        customFns,
        search[0], search[1], search[2], search[3],
        o.labelFlags,
      );
      if (!solved || solved.status !== 'ok' || !solved.ringsWorld.length) return null;
      label = project(solved.centroidWorld);
      if (o.coordinates) {
        caption += ` (${solved.exact ? '' : '~'}${Number(solved.area.toFixed(4))} sq units)`;
      }
      if (!o.visible) return null;
      const patId = `region-pat-${o.id}`;
      const fillOpacity = o.fill / 100;
      const fillRef = o.marker === 'Dot' ? color : `url(#${patId})`;
      const strokeColor = o.labelColor || color;
      const renderShape = (shape: ClipShape, key: string, fill?: string, opacityVal?: number) => {
        if (shape.kind === 'circle') {
          const c = project([shape.cx, shape.cy]);
          return (
            <ellipse
              key={key}
              cx={c[0]}
              cy={c[1]}
              rx={shape.r * scale}
              ry={shape.r * scaleY}
              fill={fill}
              fillOpacity={opacityVal}
            />
          );
        }
        if (shape.kind === 'polygon') {
          return (
            <polygon
              key={key}
              points={shape.pts.map((pt) => xy(project(pt))).join(' ')}
              fill={fill}
              fillOpacity={opacityVal}
            />
          );
        }
        return (
          <path
            key={key}
            d={shape.ringsWorld.map((r) => path(r.map((pt) => project(pt))) + 'Z').join(' ')}
            clipRule="evenodd"
            fillRule="evenodd"
            fill={fill}
            fillOpacity={opacityVal}
          />
        );
      };
      const patternDef = o.marker !== 'Dot' && (
        <pattern id={patId} width="10" height="10" patternUnits="userSpaceOnUse">
          {o.marker === 'Ring' && (
            <line x1="0" y1="5" x2="10" y2="5" stroke={color} strokeWidth="2" strokeOpacity={fillOpacity} />
          )}
          {o.marker === 'Square' && (
            <path d="M-2 10 L10 -2 M0 12 L12 0" stroke={color} strokeWidth="2" strokeOpacity={fillOpacity} />
          )}
          {o.marker === 'Diamond' && (
            <path
              d="M-2 10 L10 -2 M0 12 L12 0 M-2 0 L10 12 M0 -2 L12 10"
              stroke={color}
              strokeWidth="1.6"
              strokeOpacity={fillOpacity}
            />
          )}
        </pattern>
      );
      if (solved.clipShapes && solved.clipShapes.length > 0) {
        const clips = solved.clipShapes;
        const excludes = solved.excludeShapes ?? [];
        let node: ReactNode = renderShape(
          clips[0],
          'base',
          fillRef,
          o.marker === 'Dot' ? fillOpacity : 1,
        );
        for (let i = 1; i < clips.length; i++) {
          node = <g clipPath={`url(#region-clip-${o.id}-${i})`}>{node}</g>;
        }
        if (excludes.length > 0) {
          node = <g mask={`url(#region-mask-${o.id})`}>{node}</g>;
        }
        return (
          <g key={o.id} data-object={o.id} opacity={o.opacity / 100}>
            <defs>
              {patternDef}
              {clips.slice(1).map((sh, i) => (
                <clipPath key={i} id={`region-clip-${o.id}-${i + 1}`} clipPathUnits="userSpaceOnUse">
                  {renderShape(sh, `c-${i}`)}
                </clipPath>
              ))}
              {excludes.length > 0 && (
                <mask id={`region-mask-${o.id}`} maskUnits="userSpaceOnUse">
                  <rect x={0} y={0} width={W} height={H} fill="#ffffff" />
                  {excludes.map((sh, i) => renderShape(sh, `ex-${i}`, '#000000', 1))}
                </mask>
              )}
            </defs>
            {node}
          </g>
        );
      }
      const d = solved.ringsWorld
        .map((ring) => path(ring.map((pt) => project(pt))) + 'Z')
        .join(' ');
      return (
        <g key={o.id} data-object={o.id} opacity={o.opacity / 100}>
          {patternDef && <defs>{patternDef}</defs>}
          <path
            d={d}
            fill={fillRef}
            fillRule="evenodd"
            fillOpacity={o.marker === 'Dot' ? fillOpacity : 1}
            stroke={strokeColor}
            strokeWidth={width}
          />
        </g>
      );
    } else if (kind === 'Implicit') {
      if (three) {
        const sides = formula.split('=');
        if (sides.length > 2) throw Error('Use at most one = sign.');
        const expr = sides.length === 2 ? `(${sides[0]})-(${sides[1]})` : formula;
        const f = compile(expr, constants, 'xyz', customFns);
        const rawBounds = o.domain.trim() ? values(o.domain) : [-4, 4, -4, 4, -4, 4];
        const bounds: [number, number, number, number, number, number] =
          rawBounds.length === 2 && rawBounds[0] < rawBounds[1]
            ? [rawBounds[0], rawBounds[1], rawBounds[0], rawBounds[1], rawBounds[0], rawBounds[1]]
            : rawBounds.length === 6 &&
                rawBounds[0] < rawBounds[1] &&
                rawBounds[2] < rawBounds[3] &&
                rawBounds[4] < rawBounds[5]
              ? [rawBounds[0], rawBounds[1], rawBounds[2], rawBounds[3], rawBounds[4], rawBounds[5]]
              : (() => {
                  throw Error('Enter 2 bounds (min, max) or 6 bounds (xMin, xMax, yMin, yMax, zMin, zMax).');
                })();
        const cacheKey = `${formula}|${bounds.join(',')}|${o.resolution}|${JSON.stringify(constants)}`;
        const tris = extractImplicit3DMesh((x, y, z) => f(x, y, z), bounds, o.resolution, cacheKey);
        const faceOpacity = (o.opacity / 100) * (o.translucent ? 0.62 : 1);
        for (let i = 0; i < tris.length; i++) {
          const tri = tris[i];
          if (isSlicedOut(tri, o.sliceAxis)) continue;
          const proj = tri.map(project);
          if (!proj.every(valid)) continue;
          label ??= proj[0];
          if (!o.visible) continue;
          const depth = (proj[0][2] + proj[1][2] + proj[2][2]) / 3;
          const fillCol = shadeFaceColor(color, proj, scale, o.lighting);
          const strokeCol = o.mesh === 'Solid' && o.lighting ? fillCol : color;
          faces.push({
            depth,
            el: (
              <path
                key={o.id + '-imp-' + i}
                data-object={o.id}
                d={path(proj) + 'Z'}
                fill={fillCol}
                fillOpacity={o.mesh === 'Wireframe' ? 0 : 1}
                opacity={faceOpacity}
                stroke={strokeCol}
                strokeWidth={o.mesh === 'Solid' ? 0.65 : width * 0.18}
                strokeLinejoin="round"
                strokeDasharray={o.dash ? '3 3' : undefined}
              />
            ),
          });
        }
      } else {
        const result = contour(
          formula,
          constants,
          (x, y) => [v.x + (x - W / 2) / scale, v.y - (y - H / 2) / scaleY],
          W,
          H,
        );
        label = result.label;
        body = <path d={result.d} strokeLinecap="round" />;
      }
    } else if (kind === 'Data') {
      const a = values(formula);
      if (a.length < dim || a.length % dim !== 0) {
        throw Error(
          three
            ? 'Enter (x, y, z) triples separated by semicolons (e.g. 0, 0, 1; 1, 2, 2).'
            : 'Enter (x, y) pairs separated by semicolons (e.g. 1, 2; 2, 4; 3, 5).',
        );
      }
      const worldPts = Array.from({ length: a.length / dim }, (_, i) => a.slice(i * dim, (i + 1) * dim));
      const pts = worldPts.map(project);
      const validPts = pts.filter(valid);
      if (!validPts.length) throw Error('No valid data points to plot.');
      label = validPts[0];
      const showLine = o.mesh !== 'Wireframe';
      const showPoints = o.mesh !== 'Solid';
      const r = width + 3;
      const renderMarker = (p: Point, idx: number, wp: number[]) => (
        <g key={idx} transform={'translate(' + xy(p) + ')'}>
          {o.marker === 'Ring' ? (
            <circle r={r} fill="none" stroke={color} strokeWidth={Math.max(1.5, width * 0.7)} />
          ) : o.marker === 'Cross' ? (
            <path
              d={path([[-r, -r], [r, r]]) + path([[r, -r], [-r, r]])}
              stroke={color}
              strokeWidth={Math.max(1.5, width * 0.7)}
            />
          ) : o.marker === 'Square' || o.marker === 'Diamond' ? (
            <rect
              x={-r}
              y={-r}
              width={2 * r}
              height={2 * r}
              fill={color}
              transform={o.marker === 'Diamond' ? 'rotate(45)' : undefined}
            />
          ) : (
            <circle r={r} fill={color} />
          )}
          {o.coordinates && (
            <text
              x={r + 4}
              y={-4}
              fontSize={12}
              fontWeight={600}
              fill={color}
              stroke="none"
            >
              ({wp.map((n) => Number(n.toFixed(3))).join(', ')})
            </text>
          )}
        </g>
      );

      if (three) {
        if (!o.visible) return null;
        if (showLine) {
          for (let i = 0; i < pts.length - 1; i++) {
            if (!valid(pts[i]) || !valid(pts[i + 1])) continue;
            faces.push({
              depth: (pts[i][2] + pts[i + 1][2]) / 2,
              el: (
                <path
                  key={`${o.id}-dl-${i}`}
                  data-object={o.id}
                  d={path([pts[i], pts[i + 1]])}
                  fill="none"
                  stroke={color}
                  strokeWidth={width}
                  strokeOpacity={o.opacity / 100}
                  strokeDasharray={o.dash ? '6 5' : undefined}
                />
              ),
            });
          }
        }
        if (showPoints) {
          for (let i = 0; i < pts.length; i++) {
            if (!valid(pts[i])) continue;
            faces.push({
              depth: pts[i][2],
              el: (
                <g key={`${o.id}-dp-${i}`} data-object={o.id} opacity={o.opacity / 100}>
                  {renderMarker(pts[i], i, worldPts[i])}
                </g>
              ),
            });
          }
        }
      } else {
        body = (
          <>
            {showLine && validPts.length > 1 && <path d={path(validPts)} fill="none" />}
            {showPoints && pts.map((p, i) => (valid(p) ? renderMarker(p, i, worldPts[i]) : null))}
          </>
        );
      }
    } else if (kind === 'Function' || kind === 'Polar' || kind === 'Parametric') {
      const sample = curve(o, constants, dim, customFns);
      const explicit = kind === 'Function';
      const bounds = o.domain.trim() ? values(o.domain) : explicit ? [-Infinity, Infinity] : [0, 2 * Math.PI];
      if (bounds.length !== 2 || bounds[0] >= bounds[1]) throw Error('Enter increasing bounds.');
      const lo = explicit ? Math.max(bounds[0], v.x - frame.xSpan / 2) : bounds[0],
        hi = explicit ? Math.min(bounds[1], v.x + frame.xSpan / 2) : bounds[1];
      let d = '',
        prev: Point | undefined;
      for (let i = 0; lo < hi && i <= 1600; i++) {
        const x = lo + ((hi - lo) * i) / 1600;
        const p = project(sample(x));
        if (!valid(p) || p[1] < -H || p[1] > 2 * H) {
          prev = undefined;
          continue;
        }
        let jump = false;
        if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 5) {
          const mid = project(sample(x - (hi - lo) / 3200));
          jump = !valid(mid) || Math.hypot(mid[0] - (prev[0] + p[0]) / 2, mid[1] - (prev[1] + p[1]) / 2) > 1;
        }
        d += (prev && !jump ? 'L' : 'M') + xy(p);
        if (p[0] > 0 && p[0] < W * 0.73 && p[1] > 28 && p[1] < H) label = p;
        prev = p;
      }
      body = <path d={d} />;
    } else if (kind === 'Surface' || kind === 'Plane' || kind === 'Sphere') {
      let sample: (u: number, t: number) => Point;
      if (kind === 'Surface') {
        const f = compile(
          formula.replace(/^\s*(?:z|[a-zA-Z]\w*\s*\(\s*x\s*,\s*y\s*\))\s*=/, ''),
          constants,
          'xy',
          customFns,
        );
        const [l, r, b, h, ...rest] = values(o.domain);
        if (!(l < r && b < h) || rest.length) throw Error('Enter increasing x and y bounds.');
        sample = (u, t) => {
          const x = l + u * (r - l),
            y = b + t * (h - b);
          return [x, y, f(x, y)];
        };
      } else {
        const a = values(formula);
        if (a.length !== 4) throw Error('Enter four values.');
        if (kind === 'Sphere') {
          if (a[3] <= 0) throw Error('Radius must be positive.');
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
          if (!a[k]) throw Error('Plane needs a nonzero normal.');
          sample = (u, t) => {
            const p = [8 * u - 4, 8 * t - 4];
            p.splice(k, 0, 0);
            p[k] = (a[3] - p.reduce((sum, n, i) => sum + n * a[i], 0)) / a[k];
            return p;
          };
        }
      }
      const n = o.resolution;
      const worldMesh = Array.from({ length: n + 1 }, (_, i) =>
        Array.from({ length: n + 1 }, (_, j) => sample(i / n, j / n)),
      );
      const mesh = worldMesh.map((row) => row.map(project));
      const faceOpacity = (o.opacity / 100) * (o.translucent ? 0.62 : 1);
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const wQuad = [
            worldMesh[i][j],
            worldMesh[i + 1][j],
            worldMesh[i + 1][j + 1],
            worldMesh[i][j + 1],
          ];
          if (isSlicedOut(wQuad, o.sliceAxis)) continue;
          const quad = [mesh[i][j], mesh[i + 1][j], mesh[i + 1][j + 1], mesh[i][j + 1]];
          if (!quad.every(valid) || quad.some((p) => Math.abs(p[1] - quad[0][1]) > H)) continue;
          label ??= quad[0];
          if (!o.visible) continue;
          const depth = quad.reduce((sum, p) => sum + p[2], 0) / 4;
          const fillCol = shadeFaceColor(color, quad, scale, o.lighting);
          const strokeCol = o.mesh === 'Solid' && o.lighting ? fillCol : color;
          faces.push({
            depth,
            el: (
              <path
                key={o.id + '-' + i + '-' + j}
                data-object={o.id}
                d={path(quad) + 'Z'}
                fill={fillCol}
                fillOpacity={o.mesh === 'Wireframe' ? 0 : 1}
                opacity={faceOpacity}
                stroke={strokeCol}
                strokeWidth={o.mesh === 'Solid' ? 0.65 : width * 0.22}
                strokeLinejoin="round"
                strokeDasharray={o.dash ? '3 3' : undefined}
              />
            ),
          });
        }
    } else {
      let a: number[];
      if (kind === 'Midpoint') {
        if (three) return null;
        const { value, error } = geometry.read(o.id);
        if (value?.kind !== 'point') throw Error(error);
        a = value.at;
      } else if (kind === 'Segment' && !three) {
        const { value, error } = geometry.read(o.id);
        if (value?.kind !== 'segment') throw Error(error);
        a = [...value.a, ...value.b];
      } else {
        a = values(formula);
      }
      const count = kind === 'Circle' ? 3 : isPoint ? dim : dim * 2;
      if (kind === 'Polygon' ? a.length < 6 || a.length % 2 : a.length !== count)
        throw Error(
          kind === 'Polygon'
            ? 'Enter at least three coordinate pairs (e.g. x1, y1; x2, y2; x3, y3).'
            : 'Enter ' + count + ' coordinate values (e.g. x1, y1; x2, y2).',
        );
      const p = project(a.slice(0, dim));
      label = p;
      if (isPoint && o.coordinates)
        caption += ' (' + a.map((n) => Number(n.toFixed(4))).join(', ') + ')';
      if (isPoint && o.marker !== 'Dot') {
        const r = width + 3;
        body = (
          <g transform={'translate(' + xy(p) + ')'}>
            {o.marker === 'Ring' ? (
              <circle r={r} />
            ) : o.marker === 'Cross' ? (
              <path
                d={
                  path([
                    [-r, -r],
                    [r, r],
                  ]) +
                  path([
                    [r, -r],
                    [-r, r],
                  ])
                }
              />
            ) : (
              <rect
                x={-r}
                y={-r}
                width={2 * r}
                height={2 * r}
                fill={color}
                transform={o.marker === 'Diamond' ? 'rotate(45)' : undefined}
              />
            )}
          </g>
        );
      } else if (isPoint || kind === 'Circle') {
        if (kind === 'Circle' && a[2] < 0) throw Error('Radius must be nonnegative.');
        body = (
          <ellipse
            cx={p[0]}
            cy={p[1]}
            rx={isPoint || a[2] === 0 ? width + 3 : a[2] * scale}
            ry={isPoint || a[2] === 0 ? width + 3 : a[2] * scaleY}
            fill={color}
            fillOpacity={isPoint ? 1 : o.fill / 100}
          />
        );
      } else if (kind === 'Polygon') {
        body = (
          <path
            d={path(Array.from({ length: a.length / 2 }, (_, i) => project(a.slice(i * 2, i * 2 + 2)))) + 'Z'}
            fill={color}
            fillOpacity={o.fill / 100}
          />
        );
      } else {
        const q = project(a.slice(dim));
        const dx = q[0] - p[0],
          dy = q[1] - p[1],
          len = Math.hypot(dx, dy);
        if (!len && kind === 'Line') throw Error('Choose distinct points.');
        if (len < 1e-8) body = <circle cx={p[0]} cy={p[1]} r={width} fill={color} />;
        else {
          label = kind === 'Segment' ? [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] : q;
          if (kind === 'Segment') {
            const worldLen = three
              ? Math.hypot(a[3] - a[0], a[4] - a[1], a[5] - a[2])
              : Math.hypot(a[2] - a[0], a[3] - a[1]);
            const lenText = String(Number(worldLen.toFixed(3)));
            if (o.resolution === 12) caption = lenText;
            else if (o.resolution === 20) caption = `${caption} = ${lenText}`;
          }
          if (kind === 'Line') {
            const t = ((W / 2 - p[0]) * dx + (H / 2 - p[1]) * dy) / (len * len);
            const at = (u: number) => [p[0] + dx * u, p[1] + dy * u];
            body = <path d={path([at(t - Math.hypot(W, H) / len), at(t + Math.hypot(W, H) / len)])} />;
          } else
            body = (
              <>
                <path d={path([p, q])} />
                {kind === 'Vector' && (
                  <path
                    transform={
                      'translate(' + xy(q) + ') rotate(' + (Math.atan2(dy, dx) * 180) / Math.PI + ')'
                    }
                    d="M-12 -5L0 0L-12 5Z"
                    fill={color}
                  />
                )}
              </>
            );
        }
      }
    }
    if (!o.visible) return null;
    if (o.label && (label || o.placed)) {
      const x = o.placed ? W / 2 + (o.labelX - v.x) * scale : label![0] + 9;
      const y = o.placed ? H / 2 - (o.labelY - v.y) * scaleY : label![1] - 10;
      const size = o.labelSize,
        flags = o.labelFlags,
        ink = o.labelColor || color;
      let rendered: ReactNode;
      if (o.labelMode === 'Text' || !o.labelText) {
        rendered = (
          <text
            fontSize={size}
            xmlSpace="preserve"
            stroke={v.background}
            strokeWidth={2.5}
            paintOrder="stroke"
          >
            {labelParts(o, caption).map((part, i) => (
              <tspan
                key={i}
                fontWeight={part.flags & 1 ? 'bold' : 'normal'}
                fontStyle={part.flags & 2 ? 'italic' : 'normal'}
                textDecoration={decorations(part.flags)}
                fill={part.color || color}
              >
                {part.text}
              </tspan>
            ))}
          </text>
        );
      } else {
        try {
          if (!math) throw Error('Loading math renderer...');
          const eq = math(o.labelText, o.labelMode);
          const width = eq.width * size,
            height = eq.height * size;
          rendered = (
            <g color={ink} transform={flags & 2 ? 'skewX(-12)' : undefined}>
              <rect x={0} y={eq.top * size} width={width} height={height} fill="transparent" />
              <svg
                x={0}
                y={eq.top * size}
                width={width}
                height={height}
                viewBox={eq.viewBox}
                overflow="visible"
                pointerEvents="none"
              >
                {eq.content}
                {!!(flags & 1) && <g transform="translate(24 0)">{eq.content}</g>}
              </svg>
              {!!(flags & 4) && (
                <line x2={width} y1={size * 0.16} y2={size * 0.16} stroke={ink} strokeWidth={size * 0.065} />
              )}
              {!!(flags & 8) && (
                <line
                  x2={width}
                  y1={-size * 0.25}
                  y2={-size * 0.25}
                  stroke={ink}
                  strokeWidth={size * 0.065}
                />
              )}
            </g>
          );
        } catch (error) {
          errors.set(o.id, (error as Error).message);
        }
      }
      labels.push(
        <g
          key={o.id}
          data-object={o.id}
          data-label=""
          data-x={x}
          data-y={y}
          transform={'translate(' + x + ' ' + y + ')'}
          style={{
            cursor: o.locked ? 'default' : 'move',
            userSelect: 'none',
            filter: o.labelShadow ? 'drop-shadow(2px 2px 1.5px rgba(0,0,0,.55))' : undefined,
          }}
        >
          {rendered}
        </g>,
      );
    }
    return (
      <g key={o.id} data-object={o.id} opacity={o.opacity / 100}>
        <g
          stroke={color}
          strokeWidth={width}
          strokeLinejoin="round"
          strokeLinecap={o.dash && o.mesh === 'Wireframe' ? 'round' : undefined}
          strokeDasharray={
            o.dash
              ? o.mesh === 'Wireframe'
                ? `${Math.max(1, width * 0.5)} ${width * 2.2}`
                : '9 6'
              : undefined
          }
          fill="none"
        >
          {body}
        </g>
      </g>
    );
  }
  const shapes = objects.map((o) => {
    try {
      return render(o);
    } catch (e) {
      errors.set(o.id, (e as Error).message);
      return null;
    }
  });
  const candidateIntersections: {
    idA: string;
    idB: string;
    index: number;
    world: [number, number];
    screen: [number, number];
  }[] = [];
  if (!three && findIntersections) {
    const intersectable = objects.filter((o) => {
      const shape = o.visible && geometry.read(o.id).value;
      return shape && (accepts('path', shape) || shape.kind === 'implicit');
    });
    for (let i = 0; i < intersectable.length; i++) {
      for (let j = i + 1; j < intersectable.length; j++) {
        let pts: [number, number][];
        try {
          pts = geometry.intersectionPoints(intersectable[i].id, intersectable[j].id);
        } catch {
          continue;
        }
        pts.forEach((pt, idx) => {
          const scr = project(pt);
          if (valid(scr)) {
            candidateIntersections.push({
              idA: intersectable[i].id,
              idB: intersectable[j].id,
              index: idx,
              world: pt,
              screen: [scr[0], scr[1]],
            });
          }
        });
      }
    }
  }
  const resolvedPoints: { id: string; name: string; world: [number, number]; screen: [number, number] }[] = [];
  if (!three) {
    for (const o of objects) {
      if (!o.visible || !['Point', 'Dependent Point', 'Intersection', 'Midpoint', 'Construction'].includes(o.kind)) continue;
      const value = geometry.read(o.id).value;
      if (value?.kind === 'point') {
        const pt = value.at;
        if (pt) {
          const scr = project(pt);
          if (valid(scr)) {
            resolvedPoints.push({
              id: o.id,
              name: o.name || o.kind,
              world: pt,
              screen: [scr[0], scr[1]],
            });
          }
        }
      }
    }
  }
  return {
    errors,
    geometry,
    geometryObjects,
    descriptions,
    scale,
    scaleY,
    frame,
    axes,
    constants,
    customFns,
    candidateIntersections,
    resolvedPoints,
    tick: axes?.xGrid ?? tick,
    content: (
      <>
        <rect data-paper="" width={W} height={H} fill={v.background} />
        {pad ? (
          <svg
            x={pad}
            y={pad}
            width={W - 2 * pad}
            height={H - 2 * pad}
            viewBox={[pad, pad, W - 2 * pad, H - 2 * pad].join(' ')}
            overflow="hidden"
          >
            {grid}
            {shapes}
          </svg>
        ) : (
          grid
        )}
        {faces.sort((a, b) => a.depth - b.depth).map((f) => f.el)}
        <g pointerEvents="none" stroke={v.background} strokeWidth="3" paintOrder="stroke">
          {ticks}
        </g>
        {!pad && shapes}
        {labels}
        {v.title && (
          <text
            x={W / 2}
            y={32}
            textAnchor="middle"
            fontWeight="bold"
            fontSize="24"
            fill={v.axisColor}
            stroke={v.background}
            strokeWidth="6"
            paintOrder="stroke"
          >
            {v.title}
          </text>
        )}
      </>
    ),
  };
}
