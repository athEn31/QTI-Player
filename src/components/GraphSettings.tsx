import { appearance, view, type GraphObject, type Mode } from '../utils/graphProject';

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
              <select value={obj.mesh} onChange={(e) => edit({ mesh: e.target.value })}>
                <option value="Shaded">Points + Line</option>
                <option value="Wireframe">Points only</option>
                <option value="Solid">Line only</option>
              </select>
            </label>
          )}
          <label>
            Marker
            <select value={obj.marker} onChange={(e) => edit({ marker: e.target.value })}>
              {['Dot', 'Ring', 'Square', 'Diamond', 'Cross'].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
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
            <select
              value={!obj.dash ? 'Solid' : obj.mesh === 'Wireframe' ? 'Dotted' : 'Dashed'}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'Solid') edit({ dash: false, mesh: 'Shaded' });
                else if (val === 'Dashed') edit({ dash: true, mesh: 'Shaded' });
                else edit({ dash: true, mesh: 'Wireframe' });
              }}
            >
              <option value="Solid">Solid</option>
              <option value="Dashed">Dashed</option>
              <option value="Dotted">Dotted</option>
            </select>
          </label>
          <label>
            Label display
            <select
              value={obj.resolution === 12 ? 'Length' : obj.resolution === 20 ? 'Both' : 'Name'}
              onChange={(e) => {
                const val = e.target.value;
                edit({
                  label: true,
                  resolution: val === 'Length' ? 12 : val === 'Both' ? 20 : 28,
                });
              }}
            >
              <option value="Name">Name</option>
              <option value="Length">Length</option>
              <option value="Both">Name &amp; Length</option>
            </select>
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
      {(['Plane', 'Sphere', 'Surface'].includes(obj.kind) || (mode === '3D' && obj.kind === 'Implicit')) && (
        <>
          <label>
            Surface style
            <select value={obj.mesh} onChange={(e) => edit({ mesh: e.target.value })}>
              <option>Shaded</option>
              <option>Wireframe</option>
              <option>Solid</option>
            </select>
          </label>
          <label>
            Detail
            <select value={obj.resolution} onChange={(e) => edit({ resolution: +e.target.value })}>
              {[12, 20, 28, 40, 56, 72].map((n) => (
                <option value={n} key={n}>
                  {n} x {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Cross section
            <select value={obj.sliceAxis} onChange={(e) => edit({ sliceAxis: e.target.value })}>
              <option value="None">Full (none)</option>
              <option value="x">Slice X &gt; 0</option>
              <option value="y">Slice Y &gt; 0</option>
              <option value="z">Slice Z &gt; 0</option>
            </select>
          </label>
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
            Translucent surface
          </label>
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
      <summary>Graph appearance &amp; axes</summary>
      <div className="graph-row">
        {Object.entries(themes).map(([name, { background, gridColor, axisColor, coloredAxes }]) => (
          <button key={name} onClick={() => camera({ background, gridColor, axisColor, coloredAxes })}>
            <i style={{ background }} />
            {name}
          </button>
        ))}
      </div>
      <label>
        Graph title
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
      <div className="graph-row">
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
              {k[0]} label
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
        <label>
          Grid spacing (0 for auto)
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
          Number size {v.tickSize}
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
      <button onClick={() => camera(appearance)}>Reset appearance</button>
    </details>
  );
}
