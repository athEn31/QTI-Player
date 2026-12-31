import React from 'react';
import type { ChoiceState, ChoiceOption } from '../../types/builder';

interface Props {
    state: ChoiceState;
    onChange: (newState: ChoiceState) => void;
}

const ChoiceBuilder: React.FC<Props> = ({ state, onChange }) => {
    const updateOption = (index: number, updates: Partial<ChoiceOption>) => {
        const newOptions = [...state.options];
        newOptions[index] = { ...newOptions[index], ...updates };

        // If setting MSQ vs MCQ
        if (state.maxChoices === 1 && updates.isCorrect) {
            newOptions.forEach((opt, i) => {
                if (i !== index) opt.isCorrect = false;
            });
        }

        onChange({ ...state, options: newOptions });
    };

    const addOption = () => {
        const newId = `choice_${state.options.length + 1}`;
        onChange({
            ...state,
            options: [...state.options, { identifier: newId, text: `Option ${state.options.length + 1}`, isCorrect: false }]
        });
    };

    const removeOption = (index: number) => {
        onChange({
            ...state,
            options: state.options.filter((_, i) => i !== index)
        });
    };

    return (
        <div className="interaction-builder">
            <div className="builder-row">
                <label>
                    <input
                        type="checkbox"
                        checked={state.shuffle}
                        onChange={e => onChange({ ...state, shuffle: e.target.checked })}
                    /> Shuffle Options
                </label>
                <div className="field-group">
                    <label>Max Choices</label>
                    <input
                        type="number"
                        min="1"
                        value={state.maxChoices}
                        onChange={e => onChange({ ...state, maxChoices: parseInt(e.target.value) || 1 })}
                    />
                </div>
                <div className="field-group">
                    <label>Orientation</label>
                    <select value={state.orientation} onChange={e => onChange({ ...state, orientation: e.target.value as any })}>
                        <option value="vertical">Vertical</option>
                        <option value="horizontal">Horizontal</option>
                    </select>
                </div>
            </div>

            <div className="options-list">
                <h4>Options</h4>
                {state.options.map((option, index) => (
                    <div key={index} className="option-item">
                        <input
                            type="checkbox"
                            checked={option.isCorrect}
                            onChange={e => updateOption(index, { isCorrect: e.target.checked })}
                            title="Is Correct?"
                        />
                        <input
                            type="text"
                            value={option.text}
                            placeholder="Option text..."
                            onChange={e => updateOption(index, { text: e.target.value })}
                        />
                        <input
                            type="text"
                            className="id-input"
                            value={option.identifier}
                            placeholder="ID"
                            onChange={e => updateOption(index, { identifier: e.target.value })}
                        />
                        <button className="btn-icon delete" onClick={() => removeOption(index)}>×</button>
                    </div>
                ))}
                <button className="btn-secondary" onClick={addOption}>{'+\u00A0\u00A0Add Option'}</button>
            </div>

            <div className="feedback-section">
                <div className="field-group">
                    <label>Correct Feedback (Optional)</label>
                    <textarea
                        value={state.correctFeedback || ''}
                        onChange={e => onChange({ ...state, correctFeedback: e.target.value })}
                        placeholder="Feedback for correct answer..."
                    />
                </div>
                <div className="field-group">
                    <label>Incorrect Feedback (Optional)</label>
                    <textarea
                        value={state.incorrectFeedback || ''}
                        onChange={e => onChange({ ...state, incorrectFeedback: e.target.value })}
                        placeholder="Feedback for incorrect answer..."
                    />
                </div>
            </div>
        </div>
    );
};

export default ChoiceBuilder;
