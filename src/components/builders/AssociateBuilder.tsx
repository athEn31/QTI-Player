import React from 'react';
import type { AssociateState, AssociateItem } from '../../types/builder';

interface Props {
    state: AssociateState;
    onChange: (newState: AssociateState) => void;
}

const AssociateBuilder: React.FC<Props> = ({ state, onChange }) => {
    const updateItem = (index: number, updates: Partial<AssociateItem>) => {
        const newItems = [...state.items];
        newItems[index] = { ...newItems[index], ...updates };
        onChange({ ...state, items: newItems });
    };

    const addItem = () => {
        const newId = `item_${state.items.length + 1}`;
        onChange({
            ...state,
            items: [...state.items, { identifier: newId, text: `Item ${state.items.length + 1}` }]
        });
    };

    const removeItem = (index: number) => {
        const removedId = state.items[index].identifier;
        onChange({
            ...state,
            items: state.items.filter((_, i) => i !== index),
            correctPairs: state.correctPairs.filter(p => p.sourceId !== removedId && p.targetId !== removedId)
        });
    };

    const togglePair = (sourceId: string, targetId: string) => {
        // Normalize pair order
        const [first, second] = [sourceId, targetId].sort();
        const existingIdx = state.correctPairs.findIndex(
            p => (p.sourceId === first && p.targetId === second) || (p.sourceId === second && p.targetId === first)
        );

        if (existingIdx > -1) {
            onChange({
                ...state,
                correctPairs: state.correctPairs.filter((_, i) => i !== existingIdx)
            });
        } else {
            onChange({
                ...state,
                correctPairs: [...state.correctPairs, { sourceId: first, targetId: second }]
            });
        }
    };

    const isPaired = (id1: string, id2: string) => {
        const [first, second] = [id1, id2].sort();
        return state.correctPairs.some(
            p => (p.sourceId === first && p.targetId === second) || (p.sourceId === second && p.targetId === first)
        );
    };

    return (
        <div className="interaction-builder">
            <div className="builder-row">
                <div className="field-group">
                    <label>Max Associations</label>
                    <input
                        type="number"
                        min="1"
                        value={state.maxAssociations}
                        onChange={e => onChange({ ...state, maxAssociations: parseInt(e.target.value) || 1 })}
                    />
                </div>
                <div className="field-group">
                    <label>Min Associations</label>
                    <input
                        type="number"
                        min="0"
                        value={state.minAssociations}
                        onChange={e => onChange({ ...state, minAssociations: parseInt(e.target.value) || 0 })}
                    />
                </div>
            </div>

            <div className="options-list">
                <h4>Items</h4>
                {state.items.map((item, index) => (
                    <div key={index} className="option-item">
                        <input
                            type="text"
                            value={item.text}
                            placeholder="Item text..."
                            onChange={e => updateItem(index, { text: e.target.value })}
                        />
                        <input
                            type="text"
                            className="id-input"
                            value={item.identifier}
                            placeholder="ID"
                            onChange={e => updateItem(index, { identifier: e.target.value })}
                        />
                        <button className="btn-icon delete" onClick={() => removeItem(index)}>×</button>
                    </div>
                ))}
                <button className="btn-secondary" onClick={addItem}>{'+\u00A0\u00A0Add Item'}</button>
            </div>

            <div className="feedback-section">
                <h4>Correct Pairs (Select which items should be paired)</h4>
                <div className="associate-pairs-matrix">
                    <table className="pairs-table">
                        <thead>
                            <tr>
                                <th></th>
                                {state.items.map(item => (
                                    <th key={item.identifier}>{item.identifier}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {state.items.map((item1, i) => (
                                <tr key={item1.identifier}>
                                    <td><strong>{item1.identifier}</strong></td>
                                    {state.items.map((item2, j) => {
                                        if (j <= i) return <td key={item2.identifier}></td>;
                                        return (
                                            <td key={item2.identifier}>
                                                <input
                                                    type="checkbox"
                                                    checked={isPaired(item1.identifier, item2.identifier)}
                                                    onChange={() => togglePair(item1.identifier, item2.identifier)}
                                                />
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p className="helper-text">
                    Selected pairs: {state.correctPairs.length}
                </p>
            </div>
        </div>
    );
};

export default AssociateBuilder;
