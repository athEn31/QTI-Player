import { Box, Grid3x3, Heading, Layers, Palette, RotateCcw, Scissors, Sliders, Type } from 'lucide-react';
import { appearance, view, type GraphObject, type Mode } from '../utils/graphProject';
import { CustomSelect } from './CustomSelect';

export function ObjectStyle({
  obj,
  edit,
  mode = '2D',
}: {
  obj: GraphObject;
  edit: (p: Partial<GraphObject>) => void;
  mode?: Mode;
}) {
  return (
    <div className="graph-extra">
      {(obj.kind === 'Point' ||
        obj.kind === 'Dependent Point' ||
        obj.kind === 'Intersection' ||
        obj.kind === 'Midpoint' ||
        obj.kind === 'Construction' ||
        obj.kind === 'Data') && (
        <>
          {obj.kind === 'Data' && (
            <label>
              Plot style
              <CustomSelect
                ariaLabel="Plot style"
                value={obj.mesh}
                options={[
                  { value: 'Shaded', label: 'Points + Line' },
                  { value: 'Wireframe', label: 'Points only' },
                  { value: 'Solid', label: 'Line only' },
                ]}
                onChange={(val) => edit({ mesh: val })}
              />
            </label>
          )}
          <label>
            Marker
            <CustomSelect
              ariaLabel="Marker"
              value={obj.marker}
              options={['Dot', 'Ring', 'Square', 'Diamond', 'Cross'].map((m) => ({
                value: m,
                label: m,
              }))}
              onChange={(val) => edit({ marker: val })}
            />
          </label>
          <label className="worksheet-check">
            <input
              type="checkbox"
              checked={obj.coordinates}
              onChange={() => edit({ coordinates: !obj.coordinates, label: true })}
            />
            Show coordinates
          </label>
        </>
      )}
      {obj.kind === 'Segment' && (
        <>
          <label>
            Line style
            <CustomSelect
              ariaLabel="Line style"
              value={!obj.dash ? 'Solid' : obj.mesh === 'Wireframe' ? 'Dotted' : 'Dashed'}
              options={[
                { value: 'Solid', label: 'Solid' },
                { value: 'Dashed', label: 'Dashed' },
                { value: 'Dotted', label: 'Dotted' },
              ]}
              onChange={(val) => {
                if (val === 'Solid') edit({ dash: false, mesh: 'Shaded' });
                else if (val === 'Dashed') edit({ dash: true, mesh: 'Shaded' });
                else edit({ dash: true, mesh: 'Wireframe' });
              }}
            />
          </label>
          <label>
            Label display
            <CustomSelect
              ariaLabel="Label display"
              value={obj.resolution === 12 ? 'Length' : obj.resolution === 20 ? 'Both' : 'Name'}
              options={[
                { value: 'Name', label: 'Name' },
                { value: 'Length', label: 'Length' },
                { value: 'Both', label: 'Name & Length' },
              ]}
              onChange={(val) => {
                edit({
                  label: true,
                  resolution: val === 'Length' ? 12 : val === 'Both' ? 20 : 28,
                });
              }}
            />
          </label>
        </>
      )}
      {['Circle', 'Polygon', 'Region', 'Construction'].includes(obj.kind) && (
        <label>
          Fill opacity {obj.fill}%
          <input
            type="range"
            min="0"
            max="100"
            value={obj.fill}
            onChange={(e) => edit({ fill: +e.target.value })}
          />
        </label>
      )}
      {obj.kind === 'Region' && (
        <>
          <label>
            Fill pattern
            <select
              value={
                obj.marker === 'Ring'
                  ? 'Horizontal'
                  : obj.marker === 'Square'
                    ? 'Diagonal'
                    : obj.marker === 'Diamond'
                      ? 'Crosshatch'
                      : 'Solid'
              }
              onChange={(e) => {
                const v = e.target.value;
                edit({
                  marker:
                    v === 'Horizontal'
                      ? 'Ring'
                      : v === 'Diagonal'
                        ? 'Square'
                        : v === 'Crosshatch'
                          ? 'Diamond'
                          : 'Dot',
                });
              }}
            >
              <option value="Solid">Solid</option>
              <option value="Horizontal">Horizontal</option>
              <option value="Diagonal">Diagonal</option>
              <option value="Crosshatch">Crosshatch</option>
            </select>
          </label>
          <label>
            Border colour
            <input
              type="color"
              value={obj.labelColor || obj.color}
              onChange={(e) => edit({ labelColor: e.target.value })}
            />
          </label>
          <label className="worksheet-check">
            <input
              type="checkbox"
              checked={obj.coordinates}
              onChange={() => edit({ coordinates: !obj.coordinates, label: true })}
            />
            Show area label
          </label>
        </>
      )}
      {(['Plane', 'Sphere', 'Surface'].includes(obj.kind) ||
        (mode === '3D' &&
          (obj.kind === 'Implicit' ||
            (obj.kind === 'Parametric' &&
              (/\b[uv]\b/.test(obj.formula) ||
                obj.domain.split(/[,;]/).filter((s) => s.trim()).length === 4))))) && (
        <>
          <label>
            <span className="graph-mini-label">
              <Layers size={12} aria-hidden="true" />
              Surface style
            </span>
            <CustomSelect
              ariaLabel="Surface style"
              value={obj.mesh}
              options={['Shaded', 'Wireframe', 'Solid', 'Contour'].map((m) => ({
                value: m,
                label: m,
              }))}
              onChange={(val) => edit({ mesh: val })}
            />
          </label>
          {obj.mesh === 'Contour' && (
            <>
              <label>
                <span className="graph-mini-label">
                  <Palette size={12} aria-hidden="true" />
                  Color scheme
                </span>
                <CustomSelect
                  ariaLabel="Color scheme"
                  value={obj.contourPalette}
                  options={['Rainbow', 'Viridis', 'Plasma', 'Ocean', 'Fire', 'Monochrome'].map((p) => ({
                    value: p,
                    label: p,
                  }))}
                  onChange={(val) => edit({ contourPalette: val })}
                />
              </label>
              <label>
                <span className="graph-mini-label">
                  <Sliders size={12} aria-hidden="true" />
                  Line contrast {obj.contourLineContrast}%
                </span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={obj.contourLineContrast}
                  onChange={(e) => edit({ contourLineContrast: +e.target.value })}
                />
              </label>
            </>
          )}
          <label>
            <span className="graph-label-tip">
              Detail
              <span
                className="graph-tip-icon"
                tabIndex={0}
                aria-label="Higher detail creates smoother surfaces, but may make moving the 3D graph slower."
                data-tip="Higher detail creates smoother surfaces, but may make moving the 3D graph slower."
              >
                i
              </span>
            </span>
            <CustomSelect
              ariaLabel="Detail"
              value={String(obj.resolution)}
              options={[12, 20, 28, 40, 56, 72, 96, 128, 160, 200].map((n) => ({
                value: String(n),
                label: `${n} x ${n}`,
              }))}
              onChange={(val) => edit({ resolution: +val })}
            />
          </label>
          <label>
            <span className="graph-mini-label">
              <Scissors size={12} aria-hidden="true" />
              Cross section
            </span>
            <CustomSelect
              ariaLabel="Cross section"
              value={obj.sliceAxis}
              options={[
                { value: 'None', label: 'Full (none)' },
                { value: 'x', label: 'Slice X > 0' },
                { value: 'y', label: 'Slice Y > 0' },
                { value: 'z', label: 'Slice Z > 0' },
              ]}
              onChange={(val) => edit({ sliceAxis: val })}
            />
          </label>
          <div className="graph-check-row graph-extra-full">
            <label className="worksheet-check">
              <input
                type="checkbox"
                checked={obj.lighting}
                onChange={() => edit({ lighting: !obj.lighting })}
              />
              3D lighting
            </label>
            <label className="worksheet-check">
              <input
                type="checkbox"
                checked={obj.translucent}
                onChange={() => edit({ translucent: !obj.translucent })}
              />
              Translucent
            </label>
          </div>
        </>
      )}
    </div>
  );
}

const themes = {
  Paper: appearance,
  Midnight: { background: '#112138', gridColor: '#344962', axisColor: '#e4efff', coloredAxes: false },
  Blueprint: { background: '#16477a', gridColor: '#4173a6', axisColor: '#ffffff', coloredAxes: false },
  Cream: { background: '#fff9eb', gridColor: '#e1dac5', axisColor: '#4f4133', coloredAxes: false },
};
export function GraphSettings({
  v,
  mode,
  camera,
  tick,
}: {
  v: typeof view;
  mode: Mode;
  camera: (p: Partial<typeof view>) => void;
  tick: number;
}) {
  const three = mode === '3D';
  return (
    <details className="graph-custom">
      <summary>
        <Palette size={15} aria-hidden="true" />
        <span>Graph appearance &amp; axes</span>
      </summary>
      <div className="graph-theme-pills">
        {Object.entries(themes).map(([name, { background, gridColor, axisColor, coloredAxes }]) => (
          <button
            key={name}
            type="button"
            className="graph-theme-pill"
            onClick={() => camera({ background, gridColor, axisColor, coloredAxes })}
          >
            <i style={{ background }} />
            <span>{name}</span>
          </button>
        ))}
      </div>
      <label className="graph-field-label">
        <span className="graph-label-row">
          <Heading size={13} aria-hidden="true" />
          Graph title
        </span>
        <input
          type="text"
          value={v.title}
          maxLength={42}
          placeholder="Optional"
          onChange={(e) => camera({ title: e.target.value })}
        />
      </label>
      <div className="graph-style">
        {(['background', 'gridColor', 'axisColor'] as const).map((k, i) => (
          <label key={k}>
            {['Background', 'Grid color', 'Axis color'][i]}
            <input
              type="color"
              value={v[k]}
              onChange={(e) =>
                camera({ [k]: e.target.value, ...(k === 'axisColor' ? { coloredAxes: false } : {}) })
              }
            />
          </label>
        ))}
      </div>
      <div className="graph-check-grid">
        <label className="worksheet-check">
          <input type="checkbox" checked={v.numbers} onChange={() => camera({ numbers: !v.numbers })} />
          Tick numbers
        </label>
        <label className="worksheet-check">
          <input type="checkbox" checked={v.names} onChange={() => camera({ names: !v.names })} />
          Axis labels
        </label>
        {three ? (
          <label className="worksheet-check">
            <input
              type="checkbox"
              checked={v.coloredAxes}
              onChange={() => camera({ coloredAxes: !v.coloredAxes })}
            />
            Color by axis
          </label>
        ) : (
          <>
            <label className="worksheet-check">
              <input type="checkbox" checked={v.polar} onChange={() => camera({ polar: !v.polar })} />
              Polar grid
            </label>
            <label className="worksheet-check">
              <input type="checkbox" checked={v.snap} onChange={() => camera({ snap: !v.snap })} />
              Snap points
            </label>
          </>
        )}
      </div>
      {v.names && (
        <div className="graph-style">
          {(['xLabel', 'yLabel', 'zLabel'] as const).slice(0, three ? 3 : 2).map((k) => (
            <label key={k}>
              {k[0].toUpperCase()} label
              <input
                type="text"
                maxLength={16}
                value={v[k]}
                onChange={(e) => camera({ [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
      )}
      <div className="graph-extra">
        {three && (
          <label>
            <span className="graph-label-row">
              <Box size={13} aria-hidden="true" />
              3D grid style
            </span>
            <CustomSelect
              ariaLabel="3D grid style"
              value={v.grid3d}
              options={[
                { value: 'Plane', label: 'Plane (XY)' },
                { value: 'Box', label: '3D Box' },
              ]}
              onChange={(val) => camera({ grid3d: val })}
            />
          </label>
        )}
        <label>
          <span className="graph-label-row">
            <Grid3x3 size={13} aria-hidden="true" />
            Grid spacing (0 = auto)
          </span>
          <input
            type="number"
            min="0"
            max="10000"
            step="any"
            key={v.spacing}
            defaultValue={v.spacing}
            onBlur={(e) => {
              if (e.target.validity.valid) camera({ spacing: Number(e.target.value) });
              else e.target.value = String(v.spacing);
            }}
          />
        </label>
        <label>
          <span className="graph-label-row">
            <Type size={13} aria-hidden="true" />
            Number size ({v.tickSize}px)
          </span>
          <input
            type="range"
            min="10"
            max="24"
            value={v.tickSize}
            onChange={(e) => camera({ tickSize: +e.target.value })}
          />
        </label>
      </div>
      <p className="worksheet-help">
        Grid interval: {Number(tick.toPrecision(8))}. Very dense grids switch to automatic spacing.
      </p>
      <button type="button" className="graph-reset-btn" onClick={() => camera(appearance)}>
        <RotateCcw size={14} aria-hidden="true" />
        <span>Reset appearance</span>
      </button>
    </details>
  );
}
