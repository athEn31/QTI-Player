import { useState } from 'react';
import { EyeOff, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { Mode, view } from '../utils/graphProject';
import type { plotFrame } from '../utils/graphAxes';
import type { cartesianAxes } from '../utils/cartesianAxes';

type Props = {
  v: typeof view;
  frame: ReturnType<typeof plotFrame>;
  axes?: ReturnType<typeof cartesianAxes> | null;
  mode?: Mode;
  camera: (patch: Partial<typeof view>) => void;
};
export default function AxisSettings({ v, frame, axes, mode = '2D', camera }: Props) {
  const [error, setError] = useState('');
  if (mode === '3D' || !axes) {
    return (
      <details className="axis-settings">
        <summary>
          <SlidersHorizontal size={15} aria-hidden="true" />
          <span>Axis ranges, ticks &amp; arrows</span>
        </summary>
        <div className="axis-pair">
          <fieldset>
            <legend>3D axes style</legend>
            <label>
              Arrowheads
              <select
                aria-label="3D axis arrowheads"
                value={v.xArrows}
                onChange={(e) => camera({ xArrows: e.target.value, yArrows: e.target.value })}
              >
                <option>None</option>
                <option>Both</option>
                <option>Positive</option>
                <option>Negative</option>
              </select>
            </label>
            <label className="worksheet-check">
              <input
                aria-label="3D tick marks"
                type="checkbox"
                checked={v.xMarks}
                onChange={() => camera({ xMarks: !v.xMarks, yMarks: !v.xMarks })}
              />
              Tick marks
            </label>
            <label className="worksheet-check">
              <input
                aria-label="3D tick numbers"
                type="checkbox"
                checked={v.numbers}
                onChange={() => camera({ numbers: !v.numbers })}
              />
              Numbers
            </label>
          </fieldset>
          <fieldset>
            <legend>3D range &amp; spacing</legend>
            <label>
              View span
              <input
                aria-label="3D view span"
                type="number"
                min="0.1"
                max="10000"
                step="any"
                key={v.span}
                defaultValue={Number(v.span.toPrecision(6))}
                onBlur={(e) => {
                  const n = e.target.valueAsNumber;
                  if (Number.isFinite(n) && n >= 0.1 && n <= 10000) camera({ span: n });
                  else e.target.value = String(v.span);
                }}
              />
            </label>
            <label>
              Tick spacing (0 auto)
              <input
                aria-label="3D tick spacing"
                type="number"
                min="0"
                max="10000"
                step="any"
                value={v.spacing}
                onChange={(e) => {
                  const input = e.currentTarget;
                  if (input.validity.valid) camera({ spacing: Number(input.value) });
                }}
              />
            </label>
          </fieldset>
        </div>
        <label>
          Tick length {v.tickLength}
          <input
            type="range"
            min="2"
            max="24"
            value={v.tickLength}
            onChange={(e) => camera({ tickLength: +e.target.value })}
          />
        </label>
        <div className="graph-row">
          <button type="button" className="graph-icon-text-btn" onClick={() => camera({ xMarks: false, yMarks: false, numbers: false })}>
            <EyeOff size={14} aria-hidden="true" />
            <span>Hide ticks</span>
          </button>
          <button
            type="button"
            className="graph-icon-text-btn"
            onClick={() =>
              camera({
                xMarks: true,
                yMarks: true,
                numbers: true,
                xArrows: 'None',
                yArrows: 'None',
                tickLength: 8,
                spacing: 0,
              })
            }
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset 3D axes</span>
          </button>
        </div>
      </details>
    );
  }
  const bounds = [
    v.x - frame.xSpan / 2,
    v.x + frame.xSpan / 2,
    v.y - frame.ySpan / 2,
    v.y + frame.ySpan / 2,
  ].map((n) => Number(n.toPrecision(12)));
  return (
    <details className="axis-settings">
      <summary>
        <SlidersHorizontal size={15} aria-hidden="true" />
        <span>Axis ranges, ticks &amp; arrows</span>
      </summary>
      <form
        key={bounds.join()}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const [l, r, b, t] = ['xmin', 'xmax', 'ymin', 'ymax'].map((k) => Number(data.get(k)));
          if (!(r - l >= 0.1 && r - l <= 10000 && t - b >= 0.1 && t - b <= 10000))
            return setError('Each maximum must exceed its minimum by 0.1 to 10,000 units.');
          setError('');
          camera({
            x: (r + l) / 2,
            y: (b + t) / 2,
            span: r - l,
            heightSpan: t - b,
            equalUnits: data.has('equal'),
          });
        }}
      >
        <div className="axis-pair">
          {['X min', 'X max', 'Y min', 'Y max'].map((label, i) => (
            <label key={label}>
              {label}
              <input
                name={['xmin', 'xmax', 'ymin', 'ymax'][i]}
                type="number"
                step="any"
                min="-1000000"
                max="1000000"
                required
                defaultValue={bounds[i]}
              />
            </label>
          ))}
        </div>
        <label className="worksheet-check">
          <input key={String(v.equalUnits)} type="checkbox" name="equal" defaultChecked={v.equalUnits} />
          Equal unit lengths
        </label>
        <div className="graph-row">
          <button
            type="button"
            onClick={(e) => {
              const form = e.currentTarget.form!;
              for (const axis of ['x', 'y']) {
                const min = form.elements.namedItem(axis + 'min') as HTMLInputElement;
                const max = form.elements.namedItem(axis + 'max') as HTMLInputElement;
                const radius = Math.max(Math.abs(+min.value), Math.abs(+max.value));
                min.value = String(-radius);
                max.value = String(radius);
              }
            }}
          >
            Make symmetric
          </button>
          <button className="worksheet-primary">Apply ranges</button>
        </div>
        {error && (
          <p role="alert" className="worksheet-error">
            {error}
          </p>
        )}
      </form>
      <p className="worksheet-help">
        Equal units preserve shapes. Turn this off to fill the graph window. Reset view restores automatic
        ranges.
      </p>
      <div className="axis-pair">
        {(['x', 'y'] as const).map((axis) => {
          const name = axis.toUpperCase();
          const step = axis === 'x' ? 'xStep' : 'yStep',
            every = axis === 'x' ? 'xEvery' : 'yEvery',
            marks = axis === 'x' ? 'xMarks' : 'yMarks',
            numbers = axis === 'x' ? 'xNumbers' : 'yNumbers',
            arrows = axis === 'x' ? 'xArrows' : 'yArrows';
          return (
            <fieldset key={axis}>
              <legend>{name} axis</legend>
              <label>
                Arrowheads
                <select
                  aria-label={name + ' arrowheads'}
                  value={v[arrows]}
                  onChange={(e) => camera({ [arrows]: e.target.value })}
                >
                  <option>None</option>
                  <option>Both</option>
                  <option>Positive</option>
                  <option>Negative</option>
                </select>
              </label>
              <label className="worksheet-check">
                <input
                  aria-label={name + ' tick marks'}
                  type="checkbox"
                  checked={v[marks]}
                  onChange={() => camera({ [marks]: !v[marks] })}
                />
                Tick marks
              </label>
              <label className="worksheet-check">
                <input
                  aria-label={name + ' tick numbers'}
                  type="checkbox"
                  checked={v[numbers] && v.numbers}
                  onChange={() =>
                    camera(
                      v.numbers
                        ? { [numbers]: !v[numbers] }
                        : { numbers: true, xNumbers: axis === 'x', yNumbers: axis === 'y' },
                    )
                  }
                />
                Numbers
              </label>
              {([step, every] as const).map((k) => (
                <label key={k}>
                  {k === step ? 'Tick interval' : 'Label every'}
                  <input
                    aria-label={name + (k === step ? ' tick interval' : ' label every')}
                    type="number"
                    min="0"
                    max="10000"
                    step={k === step ? 'any' : 1}
                    value={v[k]}
                    onChange={(e) => {
                      const input = e.currentTarget;
                      if (input.validity.valid) camera({ [k]: Number(input.value) });
                    }}
                  />
                </label>
              ))}
              <small>Interval in use: {Number(axes[step].toPrecision(8))}</small>
            </fieldset>
          );
        })}
      </div>
      <p className="worksheet-help">
        0 uses automatic spacing or numbering. Set interval to 1 and label every 2 to number alternate ticks
        from zero. Very dense intervals switch to automatic.
      </p>
      <label>
        Tick length {v.tickLength}
        <input
          type="range"
          min="2"
          max="24"
          value={v.tickLength}
          onChange={(e) => camera({ tickLength: +e.target.value })}
        />
      </label>
      <div className="graph-row">
        <button onClick={() => camera({ xMarks: false, yMarks: false, xNumbers: false, yNumbers: false })}>
          No ticks or numbers
        </button>
        <button
          onClick={() =>
            camera({
              xMarks: true,
              yMarks: true,
              xNumbers: true,
              yNumbers: true,
              numbers: true,
              xStep: v.xStep || 1,
              yStep: v.yStep || 1,
              xEvery: 2,
              yEvery: 2,
            })
          }
        >
          Label every 2nd tick
        </button>
      </div>
    </details>
  );
}
