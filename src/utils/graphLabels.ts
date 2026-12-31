import type { GraphObject } from './graphProject';

type Mark = { flags: number; color: string };
function marks(o: GraphObject) {
  const result: Mark[] = [];
  for (const run of o.labelRuns) {
    while (result.length < run.end) result.push({ flags: run.flags, color: run.color });
  }
  while (result.length < o.labelText.length) result.push({ flags: o.labelFlags, color: o.labelColor });
  return result.slice(0, o.labelText.length);
}
function compress(styles: Mark[]) {
  const runs: GraphObject['labelRuns'] = [];
  styles.forEach(({ flags, color }, i) => {
    const last = runs.at(-1);
    if (last && last.flags === flags && last.color === color) last.end = i + 1;
    else runs.push({ end: i + 1, flags, color });
  });
  return runs;
}
export function formatLabel(o: GraphObject, start: number, end: number, change: number | string) {
  const styles = o.labelMode === 'Text' ? marks(o) : [];
  const whole = start === end || (start === 0 && end === styles.length);
  const selected = whole ? styles : styles.slice(start, end);
  const flag = typeof change === 'number' ? change : 0;
  const remove = selected.length ? selected.every((s) => s.flags & flag) : !!(o.labelFlags & flag);
  function apply(s: Mark) {
    if (typeof change === 'string') s.color = change;
    else s.flags = remove ? s.flags & ~flag : s.flags | flag;
  }
  selected.forEach(apply);
  const base = { flags: o.labelFlags, color: o.labelColor };
  if (whole) apply(base);
  return { labelFlags: base.flags, labelColor: base.color, labelRuns: compress(styles) };
}
export function updateLabel(o: GraphObject, text: string) {
  const old = o.labelText;
  let first = 0,
    last = 0;
  while (first < Math.min(old.length, text.length) && old[first] === text[first]) first++;
  while (last < Math.min(old.length, text.length) - first && old.at(-1 - last) === text.at(-1 - last)) last++;
  const styles = marks(o);
  const style = styles[Math.max(0, first - 1)] ?? { flags: o.labelFlags, color: o.labelColor };
  styles.splice(first, old.length - first - last, ...Array(text.length - first - last).fill(style));
  return { labelText: text, labelRuns: compress(styles) };
}
export function labelParts(o: GraphObject, caption: string) {
  const parts = [];
  let start = 0;
  for (const run of o.labelRuns) {
    parts.push({ ...run, text: caption.slice(start, run.end) });
    start = run.end;
  }
  if (start < caption.length)
    parts.push({ text: caption.slice(start), flags: o.labelFlags, color: o.labelColor });
  return parts;
}
export function decorations(flags: number) {
  return [flags & 4 ? 'underline' : '', flags & 8 ? 'line-through' : ''].join(' ').trim() || 'none';
}
