import type { GraphObject } from '../utils/graphProject';
import type { Definition, Resolved } from '../utils/geometryScene';
import { accepts, tools } from '../utils/geometryTools';
import { CustomSelect } from './CustomSelect';

export function GeometryToolForm({ definition, objects, resolve, update, exclude }: {
  definition: Definition;
  objects: GraphObject[];
  resolve: (id: string) => Resolved;
  update: (definition: Definition) => void;
  exclude?: Set<string>;
}) {
  const tool = tools[definition.operation];
  return <div className="graph-construction-fields">
    {Array.from({ length: Math.max(tool.inputs.length, definition.inputs.length) }, (_, i) => {
      const type = tool.inputs[i] ?? tool.more!;
      const current = definition.inputs[i] ?? '';
      const validObjects = objects.filter((o) => {
        if (o.id === current) return true;
        const value = resolve(o.id).value;
        return !exclude?.has(o.id) && ((definition.operation === 'Is defined' && type === 'object') ||
          (value && accepts(type, value)));
      });
      const opts = [
        { value: '', label: `Choose ${type === 'object' ? 'an object' : 'a ' + type}` },
        ...validObjects.map((o) => ({ value: o.id, label: o.name })),
        ...(current && !objects.some((o) => o.id === current)
          ? [{ value: current, label: 'Removed object' }]
          : []),
      ];
      return <label key={i}>
        <span>{type[0].toUpperCase() + type.slice(1)} {i + 1}</span>
        <CustomSelect
          value={current}
          ariaLabel={`${type} ${i + 1}`}
          options={opts}
          onChange={(val) => {
            const inputs = [...definition.inputs];
            inputs[i] = val;
            update({ ...definition, inputs });
          }}
        />
      </label>;
    })}
    {tool.more && definition.inputs.length < 32 && <button type="button" onClick={() => {
      const inputs = [...definition.inputs];
      while (inputs.length < tool.inputs.length) inputs.push('');
      update({ ...definition, inputs: [...inputs, ''] });
    }}>Add {tool.more}</button>}
    {tool.parameters.map(([label], i) => {
      const isLong = /equation|expression|matrix|formula/i.test(label);
      return <label key={i} className={isLong ? 'is-wide' : 'is-compact'}>
        <span>{label}</span>
        <input value={definition.parameters[i] ?? ''} required maxLength={256} spellCheck={false} onChange={(e) => {
          const parameters = [...definition.parameters];
          parameters[i] = e.target.value;
          update({ ...definition, parameters });
        }} />
      </label>;
    })}
  </div>;
}

