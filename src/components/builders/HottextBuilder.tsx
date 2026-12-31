import React from 'react';
import type { HottextState, HottextChoice } from '../../types/builder';

interface Props {
    state: HottextState;
    onChange: (newState: HottextState) => void;
}

const HottextBuilder: React.FC<Props> = ({ state, onChange }) => {
    const updateChoice = (index: number, updates: Partial<HottextChoice>) => {
        const newChoices = [...state.choices];
        newChoices[index] = { ...newChoices[index], ...updates };

        // If maxChoices is 1, only allow one correct answer
        if (state.maxChoices === 1 && updates.isCorrect) {
            newChoices.forEach((choice, i) => {
                if (i !== index) choice.isCorrect = false;
            });
        }

        onChange({ ...state, choices: newChoices });
    };

    const addChoice = () => {
        const newId = `hottext_${state.choices.length + 1}`;
        onChange({
            ...state,
            choices: [...state.choices, { identifier: newId, text: `word ${state.choices.length + 1}`, isCorrect: false }]
        });
    };

    const removeChoice = (index: number) => {
        onChange({
            ...state,
            choices: state.choices.filter((_, i) => i !== index)
        });
    };

    const highlightChoicesInPreview = () => {
        let highlighted = state.passage;
        state.choices.forEach((choice) => {
            // Find occurrences of the choice text and wrap them
            const regex = new RegExp(`\\b${choice.text}\\b`, 'gi');
            highlighted = highlighted.replace(regex, (match) => `<mark>${match}</mark>`);
        });
        return highlighted;
    };

    return (
        <div className="interaction-builder">
            <div className="builder-row">
                <div className="field-group">
                    <label>Max Choices</label>
                    <input
                        type="number"
                        min="1"
                        value={state.maxChoices}
                        onChange={e => onChange({ ...state, maxChoices: parseInt(e.target.value) || 1 })}
                    />
                </div>
            </div>

            <div className="field-group">
                <label>Passage Text</label>
                <textarea
                    value={state.passage}
                    onChange={e => onChange({ ...state, passage: e.target.value })}
                    placeholder="Enter the passage text. Words you add below will be clickable."
                    rows={6}
                />
            </div>

            <div className="preview-section">
                <h4>Preview (highlighted choices)</h4>
                <div
                    className="passage-preview"
                    dangerouslySetInnerHTML={{ __html: highlightChoicesInPreview() }}
                />
            </div>

            <div className="choices-list">
                <h4>Hottext Choices</h4>
                <p className="help-text">These words/phrases become clickable in the question. Mark the correct ones.</p>
                {state.choices.map((choice, index) => (
                    <div key={index} className="option-item">
                        <input
                            type="checkbox"
                            checked={choice.isCorrect}
                            onChange={e => updateChoice(index, { isCorrect: e.target.checked })}
                            title="Is Correct?"
                        />
                        <input
                            type="text"
                            value={choice.text}
                            placeholder="Word or phrase to make clickable..."
                            onChange={e => updateChoice(index, { text: e.target.value })}
                        />
                        <input
                            type="text"
                            className="id-input"
                            value={choice.identifier}
                            placeholder="ID"
                            onChange={e => updateChoice(index, { identifier: e.target.value })}
                        />
                        <button className="btn-icon delete" onClick={() => removeChoice(index)}>×</button>
                    </div>
                ))}
                <button className="btn-secondary" onClick={addChoice}>{'+\u00A0\u00A0Add Hottext Choice'}</button>
            </div>
        </div>
    );
};

export default HottextBuilder;
