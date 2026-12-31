import React from 'react';
import type { TextEntryState } from '../../types/builder';

interface Props {
    state: TextEntryState;
    onChange: (newState: TextEntryState) => void;
}

const TextEntryBuilder: React.FC<Props> = ({ state, onChange }) => {
    const addAnswer = () => {
        onChange({ ...state, expectedAnswers: [...state.expectedAnswers, ''] });
    };

    const updateAnswer = (index: number, val: string) => {
        const newAnswers = [...state.expectedAnswers];
        newAnswers[index] = val;
        onChange({ ...state, expectedAnswers: newAnswers });
    };

    const removeAnswer = (index: number) => {
        onChange({ ...state, expectedAnswers: state.expectedAnswers.filter((_, i) => i !== index) });
    };

    return (
        <div className="interaction-builder">
            <div className="builder-row">
                <label>
                    <input
                        type="checkbox"
                        checked={state.caseSensitive}
                        onChange={e => onChange({ ...state, caseSensitive: e.target.checked })}
                    /> Case Sensitive
                </label>
                <label>
                    <input
                        type="checkbox"
                        checked={state.numericOnly}
                        onChange={e => onChange({ ...state, numericOnly: e.target.checked })}
                    /> Numeric Only
                </label>
            </div>

            <div className="field-group">
                <label>Expected Length</label>
                <input
                    type="number"
                    value={state.expectedLength}
                    onChange={e => onChange({ ...state, expectedLength: parseInt(e.target.value) || 0 })}
                />
            </div>

            <div className="field-group">
                <label>Placeholder Text</label>
                <input
                    type="text"
                    value={state.placeholder}
                    onChange={e => onChange({ ...state, placeholder: e.target.value })}
                    placeholder="e.g. Type answer here..."
                />
            </div>

            {state.numericOnly && (
                <div className="field-group">
                    <label>Tolerance (±)</label>
                    <input
                        type="number"
                        step="0.01"
                        value={state.tolerance}
                        onChange={e => onChange({ ...state, tolerance: parseFloat(e.target.value) || 0 })}
                    />
                </div>
            )}

            <div className="answers-list">
                <h4>Expected Answer(s)</h4>
                {state.expectedAnswers.map((answer, index) => (
                    <div key={index} className="answer-item">
                        <input
                            type={state.numericOnly ? "number" : "text"}
                            value={answer}
                            onChange={e => updateAnswer(index, e.target.value)}
                            placeholder="Correct answer..."
                        />
                        {state.expectedAnswers.length > 1 && (
                            <button className="btn-icon delete" onClick={() => removeAnswer(index)}>×</button>
                        )}
                    </div>
                ))}
                <button className="btn-secondary" onClick={addAnswer}>{'+\u00A0\u00A0Add Alternative Answer'}</button>
            </div>
        </div>
    );
};

export default TextEntryBuilder;
