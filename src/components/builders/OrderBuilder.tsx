import React from 'react';
import type { OrderState } from '../../types/builder';

interface Props {
    state: OrderState;
    onChange: (newState: OrderState) => void;
}

const OrderBuilder: React.FC<Props> = ({ state, onChange }) => {
    const addItem = () => {
        const newId = `item_${state.items.length + 1}`;
        const newItem = { identifier: newId, text: `Item ${state.items.length + 1}` };
        onChange({
            ...state,
            items: [...state.items, newItem],
            correctOrder: [...state.correctOrder, newId]
        });
    };

    const updateItem = (index: number, val: string) => {
        const newItems = [...state.items];
        newItems[index].text = val;
        onChange({ ...state, items: newItems });
    };

    const moveItem = (index: number, direction: 'up' | 'down') => {
        const newOrder = [...state.correctOrder];
        const newIndex = direction === 'up' ? index - 1 : index + 1;
        if (newIndex < 0 || newIndex >= newOrder.length) return;

        [newOrder[index], newOrder[newIndex]] = [newOrder[newIndex], newOrder[index]];
        onChange({ ...state, correctOrder: newOrder });
    };

    const removeItem = (index: number) => {
        const idToRemove = state.items[index].identifier;
        onChange({
            ...state,
            items: state.items.filter((_, i) => i !== index),
            correctOrder: state.correctOrder.filter(id => id !== idToRemove)
        });
    };

    return (
        <div className="interaction-builder">
            <p className="help-text">Drag (or use buttons) to arrange items in the <b>correct</b> order.</p>

            <div className="order-items-list">
                {state.correctOrder.map((id, index) => {
                    const itemIdx = state.items.findIndex(it => it.identifier === id);
                    if (itemIdx === -1) return null;
                    const item = state.items[itemIdx];

                    return (
                        <div key={id} className="option-item order-row">
                            <div className="order-controls">
                                <button className="btn-icon" onClick={() => moveItem(index, 'up')} disabled={index === 0}>↑</button>
                                <button className="btn-icon" onClick={() => moveItem(index, 'down')} disabled={index === state.correctOrder.length - 1}>↓</button>
                            </div>
                            <span className="order-index">{index + 1}.</span>
                            <input
                                type="text"
                                value={item.text}
                                onChange={e => updateItem(itemIdx, e.target.value)}
                                placeholder="Item text..."
                            />
                            <input
                                type="text"
                                className="id-input"
                                value={item.identifier}
                                readOnly
                            />
                            <button className="btn-icon delete" onClick={() => removeItem(itemIdx)}>×</button>
                        </div>
                    );
                })}
                <button className="btn-secondary" onClick={addItem}>{'+\u00A0\u00A0Add Item'}</button>
            </div>
        </div>
    );
};

export default OrderBuilder;
