import React, { useState, useEffect, useMemo } from 'react';
import './GeneratePage.css';
import type { BuilderState, InteractionType } from '../types/builder';
import { generateQTIXML } from '../utils/QTIGenerator';
import ChoiceBuilder from '../components/builders/ChoiceBuilder';
import TextEntryBuilder from '../components/builders/TextEntryBuilder';
import InlineChoiceBuilder from '../components/builders/InlineChoiceBuilder';
import HotspotBuilder from '../components/builders/HotspotBuilder';
import OrderBuilder from '../components/builders/OrderBuilder';
import XMLCodeEditor from '../components/XMLCodeEditor';
import AdBanner from '../components/AdBanner';

const INITIAL_STATE: BuilderState = {
    common: {
        title: 'New Question',
        identifier: `item_${Math.floor(Math.random() * 10000)}`,
        prompt: 'Enter your question prompt here.'
    },
    interactionType: 'choice',
    perType: {
        choice: {
            shuffle: false,
            maxChoices: 1,
            orientation: 'vertical',
            options: [
                { identifier: 'choice_1', text: 'Option A', isCorrect: true },
                { identifier: 'choice_2', text: 'Option B', isCorrect: false }
            ]
        },
        textEntry: {
            expectedAnswers: [''],
            caseSensitive: false,
            numericOnly: false,
            tolerance: 0,
            placeholder: 'Type here...',
            expectedLength: 15
        },
        inlineChoice: {
            template: 'The capital of [blank_1] is [blank_2].',
            blanks: {
                blank_1: {
                    id: 'blank_1',
                    options: [
                        { identifier: 'fr', text: 'France', isCorrect: true },
                        { identifier: 'de', text: 'Germany', isCorrect: false }
                    ]
                },
                blank_2: {
                    id: 'blank_2',
                    options: [
                        { identifier: 'pa', text: 'Paris', isCorrect: true },
                        { identifier: 'be', text: 'Berlin', isCorrect: false }
                    ]
                }
            }
        },
        hotspot: {
            imageUrl: 'https://images.unsplash.com/photo-1579353977828-2a4eab540b9a?q=80&w=1000&auto=format&fit=crop',
            width: 600,
            height: 400,
            maxChoices: 1,
            hotspots: [
                { identifier: 'hs_1', shape: 'rect', coords: '50,50,150,150', isCorrect: true }
            ]
        },
        order: {
            items: [
                { identifier: 'it_1', text: 'Step 1' },
                { identifier: 'it_2', text: 'Step 2' },
                { identifier: 'it_3', text: 'Step 3' }
            ],
            correctOrder: ['it_1', 'it_2', 'it_3']
        }
    }
};

const GeneratePage: React.FC = () => {
    const [state, setState] = useState<BuilderState>(INITIAL_STATE);
    const [errors, setErrors] = useState<string[]>([]);

    const xmlResult = useMemo(() => generateQTIXML(state), [state]);

    const validate = () => {
        const errs: string[] = [];
        if (!state.common.title) errs.push('Title is required');
        if (!state.common.identifier) errs.push('Identifier is required');

        if (state.interactionType === 'choice') {
            const s = state.perType.choice;
            if (s.options.length < 2) errs.push('At least 2 options are required');
            if (!s.options.some(o => o.isCorrect)) errs.push('At least one correct option is required');
        } else if (state.interactionType === 'textEntry') {
            const s = state.perType.textEntry;
            if (s.expectedAnswers.some(a => !a.trim())) errs.push('All expected answers must be filled');
        } else if (state.interactionType === 'hotspot') {
            const s = state.perType.hotspot;
            if (!s.imageUrl) errs.push('Image URL is required');
            if (s.hotspots.length === 0) errs.push('At least one hotspot is required');
            if (!s.hotspots.some(h => h.isCorrect)) errs.push('At least one correct hotspot is required');
        }

        setErrors(errs);
        return errs.length === 0;
    };

    useEffect(() => {
        validate();
    }, [state]);

    const downloadXML = () => {
        const blob = new Blob([xmlResult], { type: 'text/xml' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${state.common.identifier || 'item'}.xml`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const copyToClipboard = () => {
        navigator.clipboard.writeText(xmlResult);
        alert('XML copied to clipboard!');
    };

    return (
        <div className="builder-page">
            <div className="builder-container">
                {/* Left Column: Form Builder */}
                <div className="builder-column form-panel">
                    <div className="premium-card">
                        <div className="header-with-actions">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                <img src="/logo.png" alt="Logo" style={{ height: '32px', width: 'auto' }} />
                                <h1>QTI 3.0 Item Builder</h1>
                            </div>
                            <button className="btn-secondary" onClick={() => setState(INITIAL_STATE)}>Reset</button>
                        </div>

                        <div className="common-fields">
                            <div className="form-group">
                                <label>Question Title</label>
                                <input
                                    type="text"
                                    value={state.common.title}
                                    onChange={e => setState({ ...state, common: { ...state.common, title: e.target.value } })}
                                />
                            </div>
                            <div className="form-group">
                                <label>Item Identifier</label>
                                <input
                                    type="text"
                                    value={state.common.identifier}
                                    onChange={e => setState({ ...state, common: { ...state.common, identifier: e.target.value.replace(/\s/g, '_') } })}
                                />
                            </div>
                            <div className="form-group">
                                <label>Interaction Type</label>
                                <select
                                    value={state.interactionType}
                                    onChange={e => setState({ ...state, interactionType: e.target.value as InteractionType })}
                                >
                                    <optgroup label="Choice">
                                        <option value="choice">Multiple Choice / Select</option>
                                    </optgroup>
                                    <optgroup label="Text">
                                        <option value="textEntry">Text Entry / Numeric</option>
                                        <option value="inlineChoice">Inline Choice (Dropdown)</option>
                                    </optgroup>
                                    <optgroup label="Graphic">
                                        <option value="hotspot">Hotspot</option>
                                    </optgroup>
                                    <optgroup label="Ordering">
                                        <option value="order">Order Interaction</option>
                                    </optgroup>
                                </select>
                            </div>
                            <div className="form-group">
                                <label>Prompt / Question Text</label>
                                <textarea
                                    value={state.common.prompt}
                                    onChange={e => setState({ ...state, common: { ...state.common, prompt: e.target.value } })}
                                />
                            </div>
                        </div>

                        <div className="dynamic-builder-section">
                            {state.interactionType === 'choice' && (
                                <ChoiceBuilder
                                    state={state.perType.choice}
                                    onChange={newState => setState({ ...state, perType: { ...state.perType, choice: newState } })}
                                />
                            )}
                            {state.interactionType === 'textEntry' && (
                                <TextEntryBuilder
                                    state={state.perType.textEntry}
                                    onChange={newState => setState({ ...state, perType: { ...state.perType, textEntry: newState } })}
                                />
                            )}
                            {state.interactionType === 'inlineChoice' && (
                                <InlineChoiceBuilder
                                    state={state.perType.inlineChoice}
                                    onChange={newState => setState({ ...state, perType: { ...state.perType, inlineChoice: newState } })}
                                />
                            )}
                            {state.interactionType === 'hotspot' && (
                                <HotspotBuilder
                                    state={state.perType.hotspot}
                                    onChange={newState => setState({ ...state, perType: { ...state.perType, hotspot: newState } })}
                                />
                            )}
                            {state.interactionType === 'order' && (
                                <OrderBuilder
                                    state={state.perType.order}
                                    onChange={newState => setState({ ...state, perType: { ...state.perType, order: newState } })}
                                />
                            )}
                        </div>

                        {errors.length > 0 && (
                            <div className="validation-errors">
                                {errors.map((err, i) => <div key={i} className="error-item">{err}</div>)}
                            </div>
                        )}

                        <div className="builder-actions">
                            <button
                                className="btn-primary"
                                disabled={errors.length > 0}
                                onClick={downloadXML}
                            >
                                Download XML
                            </button>
                            <button
                                className="btn-secondary"
                                onClick={copyToClipboard}
                            >
                                Copy to Clipboard
                            </button>
                            <div className={`status-badge ${errors.length === 0 ? 'valid' : 'invalid'}`}>
                                {errors.length === 0 ? '✓ Valid' : '× Invalid'}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Column: XML Preview */}
                <div className="builder-column preview-panel">
                    <div className="premium-card sticky-preview">
                        <h2>Live XML Preview</h2>
                        <XMLCodeEditor value={xmlResult} readOnly />
                    </div>
                </div>
            </div>
            {/* Ad unit below the builder */}
            <AdBanner slot="4444444444" format="horizontal" style={{ padding: '0 1rem' }} />
        </div>
    );
};

export default GeneratePage;
