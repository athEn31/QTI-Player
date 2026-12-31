import React from 'react';
import type { InlineChoiceState, InlineChoiceOption } from '../../types/builder';

interface Props {
    state: InlineChoiceState;
    onChange: (newState: InlineChoiceState) => void;
}

const InlineChoiceBuilder: React.FC<Props> = ({ state, onChange }) => {
    // Ensure blanks are initialized when component mounts or state changes
    
    const updateTemplate = (val: string) => {
        // Basic auto-detection of blanks in template [blank_1]
        const matches = val.match(/\[blank_\d+\]/g) || [];
        const newBlanks = { ...state.blanks };

        matches.forEach(match => {
            const id = match.slice(1, -1);
            if (!newBlanks[id]) {
                newBlanks[id] = {
                    id,
                    options: [
                        { identifier: 'opt_1', text: 'Option 1', isCorrect: true },
                        { identifier: 'opt_2', text: 'Option 2', isCorrect: false }
                    ]
                };
            }
        });

        onChange({ ...state, template: val, blanks: newBlanks });
    };

    const updateBlankOption = (blankId: string, optIndex: number, updates: Partial<InlineChoiceOption>) => {
        const newBlanks = { ...state.blanks };
        const newOptions = [...newBlanks[blankId].options];
        newOptions[optIndex] = { ...newOptions[optIndex], ...updates };

        if (updates.isCorrect) {
            newOptions.forEach((opt, i) => {
                if (i !== optIndex) opt.isCorrect = false;
            });
        }

        newBlanks[blankId] = { ...newBlanks[blankId], options: newOptions };
        onChange({ ...state, blanks: newBlanks });
    };

    const addOption = (blankId: string) => {
        const newBlanks = { ...state.blanks };
        const blank = newBlanks[blankId];
        const newId = `opt_${blank.options.length + 1}`;
        newBlanks[blankId] = {
            ...blank,
            options: [...blank.options, { identifier: newId, text: `Option ${blank.options.length + 1}`, isCorrect: false }]
        };
        onChange({ ...state, blanks: newBlanks });
    };

    return (
        <div className="interaction-builder">
            <div className="field-group">
                <label>Text Template</label>
                <p className="help-text">Use <code>[blank_1]</code>, <code>[blank_2]</code> etc. for dropdown positions.</p>
                <textarea
                    value={state.template}
                    onChange={e => updateTemplate(e.target.value)}
                    placeholder="The capital of [blank_1] is [blank_2]."
                    rows={4}
                />
            </div>

            <div className="blanks-section">
                {Object.keys(state.blanks).length > 0 ? (
                    Object.keys(state.blanks).map(blankId => (
                        <div key={blankId} className="blank-config">
                            <h4>Options for {blankId}</h4>
                            {state.blanks[blankId].options.map((opt, idx) => (
                                <div key={idx} className="option-item">
                                    <input
                                        type="radio"
                                        name={`correct_${blankId}`}
                                        checked={opt.isCorrect}
                                        onChange={() => updateBlankOption(blankId, idx, { isCorrect: true })}
                                    />
                                    <input
                                        type="text"
                                        value={opt.text}
                                        onChange={e => updateBlankOption(blankId, idx, { text: e.target.value })}
                                    />
                                    <input
                                        type="text"
                                        className="id-input"
                                        value={opt.identifier}
                                        onChange={e => updateBlankOption(blankId, idx, { identifier: e.target.value })}
                                    />
                                </div>
                            ))}
                            <button className="btn-secondary" onClick={() => addOption(blankId)}>{'+\u00A0\u00A0Add Option'}</button>
                        </div>
                    ))
                ) : (
                    <p className="help-text">No blanks detected. Use [blank_1], [blank_2] etc. in the template above.</p>
                )}
            </div>
        </div>
    );
};

export default InlineChoiceBuilder;
