import type { ReactNode } from 'react';
import { axisInterval, axisTicks, type plotFrame } from './graphAxes';
import type { view } from './graphProject';

export function cartesianAxes(v: typeof view, frame: ReturnType<typeof plotFrame>) {
  const { W, H, scale, scaleY, xSpan, ySpan, pad } = frame;
  const originX = W / 2 - v.x * scale,
    originY = H / 2 + v.y * scaleY;
  const axisX = Math.min(W - pad, Math.max(pad, originX)),
    axisY = Math.min(H - pad, Math.max(pad, originY));
  const grid: ReactNode[] = [],
    ticks: ReactNode[] = [];
  const color = v.axisColor;
  const xGrid = axisInterval(xSpan, v.spacing, scale);
  const yGrid = axisInterval(ySpan, v.spacing, scaleY);
  const xStep = axisInterval(xSpan, v.xStep || xGrid, scale);
  const yStep = axisInterval(ySpan, v.yStep || yGrid, scaleY);
  if (v.grid && v.polar) {
    const d = Math.hypot(v.x, v.y),
      extent = Math.hypot(xSpan, ySpan) / 2;
    const interval = axisInterval(2 * extent, v.spacing, Math.min(scale, scaleY));
    for (const { value: r } of axisTicks(d, 2 * extent, interval, 1)) {
      if (r > 0)
        grid.push(
          <ellipse
            key={'ring' + r}
            cx={originX}
            cy={originY}
            rx={r * scale}
            ry={r * scaleY}
            stroke={v.gridColor}
            fill="none"
          />,
        );
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 12,
        dx = (d + extent) * Math.cos(a) * scale,
        dy = (d + extent) * Math.sin(a) * scaleY;
      grid.push(
        <line
          key={'ray' + i}
          x1={originX - dx}
          x2={originX + dx}
          y1={originY - dy}
          y2={originY + dy}
          stroke={v.gridColor}
        />,
      );
    }
  }
  for (const axis of ['x', 'y'] as const) {
    const x = axis === 'x';
    const center = x ? v.x : v.y,
      span = x ? xSpan : ySpan,
      unit = x ? scale : scaleY;
    const position = (n: number) => (x ? W / 2 + (n - center) * unit : H / 2 - (n - center) * unit);
    if (v.grid && !v.polar) {
      const interval = x ? xGrid : yGrid;
      for (const { value } of axisTicks(center, span, interval, 1)) {
        const p = position(value);
        grid.push(
          <line
            key={axis + 'g' + value}
            x1={x ? p : pad}
            x2={x ? p : W - pad}
            y1={x ? pad : p}
            y2={x ? H - pad : p}
            stroke={v.gridColor}
          />,
        );
      }
    }
    if (!v.axes) continue;
    const step = x ? xStep : yStep;
    const every =
      (x ? v.xEvery : v.yEvery) || Math.max(1, Math.ceil(((x ? 2.7 : 1.15) * v.tickSize) / (step * unit)));
    const arrows = x ? v.xArrows : v.yArrows;
    const low = arrows === 'Both' || arrows === 'Negative',
      high = arrows === 'Both' || arrows === 'Positive';
    const margin = pad ? pad - 20 : 3;
    const start = x ? margin : H - margin,
      end = x ? W - margin : margin;
    ticks.push(
      <line
        key={axis}
        stroke={color}
        strokeWidth="1.6"
        x1={x ? start : axisX}
        x2={x ? end : axisX}
        y1={x ? axisY : start}
        y2={x ? axisY : end}
      />,
    );
    for (const positive of [false, true]) {
      if (!(positive ? high : low)) continue;
      const tip = positive ? end : start;
      ticks.push(
        <path
          key={axis + positive}
          data-arrow={axis + (positive ? '+' : '-')}
          fill={color}
          d="M0 0 L-13 -5 L-10 0 L-13 5Z"
          transform={
            'translate(' +
            (x ? tip : axisX) +
            ' ' +
            (x ? axisY : tip) +
            ') rotate(' +
            ((x ? 0 : -90) + (positive ? 0 : 180)) +
            ')'
          }
        />,
      );
    }
    const marks = x ? v.xMarks : v.yMarks;
    const numbers = v.numbers && (x ? v.xNumbers : v.yNumbers);
    const r = marks ? v.tickLength / 2 : 0;
    const right = axisX < Math.max(35, v.tickSize * 2);
    const above = axisY > H - v.tickSize - 12;
    for (const { value, numbered } of axisTicks(center, span, step, every)) {
      const p = position(value);
      if (!pad && (p < 12 || p > (x ? W : H) - 12)) continue;
      if (marks)
        ticks.push(
          <line
            key={axis + 'm' + value}
            data-tick={axis}
            stroke={color}
            strokeWidth="1.35"
            x1={x ? p : axisX - r}
            x2={x ? p : axisX + r}
            y1={x ? axisY - r : p}
            y2={x ? axisY + r : p}
          />,
        );
      if (!numbers || !numbered || value === 0) continue;
      const tx = x ? p : axisX + (right ? 1 : -1) * (r + 5);
      const ty = x ? axisY + (above ? -r - 6 : r + v.tickSize + 2) : p + v.tickSize * 0.33;
      ticks.push(
        <text
          key={axis + 'n' + value}
          data-number={axis}
          x={tx}
          y={ty}
          fontSize={v.tickSize}
          textAnchor={x ? 'middle' : right ? 'start' : 'end'}
          fill={color}
        >
          {value}
        </text>,
      );
    }
    if (v.names)
      ticks.push(
        <text
          key={axis + 'name'}
          fill={color}
          fontWeight="bold"
          x={x ? W - Math.max(12, pad - 15) : axisX + (right ? -10 : 12)}
          y={x ? Math.max(20, axisY - 13) : Math.max(v.title ? 56 : 22, pad - 6)}
          textAnchor={x || right ? 'end' : 'start'}
        >
          {x ? v.xLabel : v.yLabel}
        </text>,
      );
  }
  return { grid, ticks, xGrid, yGrid, xStep, yStep };
}
