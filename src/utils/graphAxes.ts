import type { view } from './graphProject';

export function plotFrame(v: typeof view, width: number, height: number, three = false) {
  const exact = !three && v.heightSpan > 0;
  let W = width,
    H = height;
  const pad = exact ? Math.max(v.title ? 58 : 42, v.tickSize * 2) : 0;
  if (exact && v.equalUnits) {
    // Keep output consistent across devices, reserving a border for arrows and numbers.
    const unit = 900 / Math.max(v.span, v.heightSpan);
    W = v.span * unit + 2 * pad;
    H = v.heightSpan * unit + 2 * pad;
  }
  const scale = exact ? (W - 2 * pad) / v.span : Math.min(W, (H * 4) / 3) / v.span;
  const scaleY = exact ? (H - 2 * pad) / v.heightSpan : scale;
  const xSpan = exact ? v.span : W / scale,
    ySpan = exact ? v.heightSpan : H / scaleY;
  return { W, H, pad, scale, scaleY, xSpan, ySpan };
}

export function axisInterval(span: number, requested: number, scale: number) {
  const base = 10 ** Math.floor(Math.log10(span / 10));
  const auto = base * (span / base > 50 ? 5 : span / base > 22 ? 2 : 1);
  return requested > 0 && span / requested <= 500 && requested * scale >= 2 ? requested : auto;
}

export function axisTicks(center: number, span: number, step: number, every: number) {
  const first = Math.ceil((center - span / 2) / step - 1e-8);
  const last = Math.floor((center + span / 2) / step + 1e-8);
  const ticks = [];
  for (let i = first; i <= last && ticks.length < 502; i++) {
    ticks.push({ value: Number((i * step).toPrecision(13)), numbered: i % every === 0 });
  }
  return ticks;
}
