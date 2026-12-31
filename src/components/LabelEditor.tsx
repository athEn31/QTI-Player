import { useRef, useState } from 'react';
import type { GraphObject } from '../utils/graphProject';
import { formatLabel, updateLabel, labelParts, decorations } from '../utils/graphLabels';

export default function LabelEditor({
  obj: o,
  edit,
}: {
  obj: GraphObject;
  edit: (patch: Partial<GraphObject>) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  const [range, setRange] = useState([0, 0]);
  const plain = o.labelMode === 'Text';
  const [start, end] = plain ? range : [0, 0];
  const style = start === end ? null : o.labelRuns.find((r) => r.end > start);
  function format(value: string | number) {
    const input = field.current;
    edit(formatLabel(o, input?.selectionStart ?? 0, input?.selectionEnd ?? 0, value));
    if (plain && typeof value === 'number') field.current?.focus();
  }
  return (
    <fieldset className="label-editor" disabled={o.locked}>
      <div className="worksheet-section-bar">
        <label htmlFor="label-source">Label content</label>
        <select
          aria-label="Label format"
          value={o.labelMode}
          onChange={(e) => {
            setRange([0, 0]);
            edit({
              labelMode: e.target.value,
              labelRuns: [],
              labelFlags: e.target.value === 'Text' ? 1 : 0,
              labelText: e.target.value === 'Text' ? o.labelText.slice(0, 256) : o.labelText,
            });
          }}
        >
          <option>Text</option>
          <option>LaTeX</option>
          <option>MathML</option>
        </select>
      </div>
      {plain ? (
        <input
          type="text"
          id="label-source"
          ref={field}
          placeholder={o.name || o.kind}
          value={o.labelText}
          maxLength={256}
          onSelect={(e) => setRange([e.currentTarget.selectionStart ?? 0, e.currentTarget.selectionEnd ?? 0])}
          onChange={(e) => edit(updateLabel(o, e.target.value))}
        />
      ) : (
        <textarea
          id="label-source"
          spellCheck={false}
          rows={3}
          maxLength={2048}
          value={o.labelText}
          placeholder={o.labelMode === 'LaTeX' ? 'x^2 + y^2' : '<math><mi>x</mi></math>'}
          onChange={(e) => edit({ labelText: e.target.value })}
        />
      )}
      <div className="label-tools graph-row" role="group" aria-label="Label formatting">
        {['Bold', 'Italic', 'Underline', 'Strikethrough'].map((title, i) => (
          <button
            key={title}
            aria-label={title}
            title={title}
            aria-pressed={!!((style?.flags ?? o.labelFlags) & (1 << i))}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => format(1 << i)}
          >
            {[<b>B</b>, <em>I</em>, <u>U</u>, <s>S</s>][i]}
          </button>
        ))}
        <input
          type="color"
          aria-label="Label color"
          title="Label color"
          value={style?.color || o.labelColor || o.color}
          onChange={(e) => format(e.target.value)}
        />
        <button
          onClick={() => edit({ labelShadow: !o.labelShadow })}
          aria-pressed={o.labelShadow}
          title="Shadow"
          aria-label="Shadow"
          className="label-shadow"
        >
          A
        </button>
      </div>
      {plain && (
        <div
          className="label-sample"
          aria-label="Label preview"
          style={{ fontSize: o.labelSize, textShadow: o.labelShadow ? '2px 2px 2px #8091a8' : 'none' }}
        >
          {labelParts(o, o.labelText || o.name || o.kind).map((part, index) => (
            <span
              key={index}
              style={{
                fontWeight: part.flags & 1 ? 700 : 400,
                fontStyle: part.flags & 2 ? 'italic' : 'normal',
                textDecoration: decorations(part.flags),
                color: part.color || o.color,
              }}
            >
              {part.text}
            </span>
          ))}
        </div>
      )}
      <p className="worksheet-help">
        {plain
          ? 'Select words to format them, or leave the selection empty to style the whole label. Blank text uses the object name.'
          : o.labelMode === 'LaTeX'
            ? 'Enter a math expression, such as x^2 or \\frac{a}{b}.'
            : 'Enter presentation MathML with a <math> root.'}
      </p>
      <label>
        Label size {o.labelSize}
        <input
          type="range"
          min="10"
          max="36"
          value={o.labelSize}
          onChange={(e) => edit({ labelSize: +e.target.value })}
        />
      </label>
      <div className="graph-row">
        <button
          onClick={() =>
            edit({
              labelFlags: plain ? 1 : 0,
              labelColor: '',
              labelRuns: [],
              labelShadow: false,
              labelSize: 18,
            })
          }
        >
          Clear styles
        </button>
        <button disabled={!o.placed} onClick={() => edit({ placed: false })}>
          Reset position
        </button>
      </div>
      <p className="worksheet-help">Drag the label on the graph to place it.</p>
    </fieldset>
  );
}
