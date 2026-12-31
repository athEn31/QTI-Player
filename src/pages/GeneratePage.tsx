import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import { usePersistedState } from '../hooks/usePersistedState';
import './GeneratePage.css';
import type { BuilderState, InteractionType } from '../types/builder';
import { generateQTIXML } from '../utils/QTIGenerator';
import ChoiceBuilder from '../components/builders/ChoiceBuilder';
import TextEntryBuilder from '../components/builders/TextEntryBuilder';
import InlineChoiceBuilder from '../components/builders/InlineChoiceBuilder';
import HottextBuilder from '../components/builders/HottextBuilder';
import HotspotBuilder from '../components/builders/HotspotBuilder';
import OrderBuilder from '../components/builders/OrderBuilder';
import AssociateBuilder from '../components/builders/AssociateBuilder';
import DrawingBuilder from '../components/builders/DrawingBuilder';
import XMLCodeEditor from '../components/XMLCodeEditor';
import AdBanner from '../components/AdBanner';
import { FeedbackModal } from '../components/FeedbackModal';
import { shouldTriggerFeedback } from '../utils/feedbackPrompt';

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
        hottext: {
            passage: 'The quick brown fox jumps over the lazy dog. This is a classic pangram used for testing.',
            maxChoices: 1,
            choices: [
                { identifier: 'ht_1', text: 'quick', isCorrect: true },
                { identifier: 'ht_2', text: 'brown', isCorrect: false },
                { identifier: 'ht_3', text: 'pangram', isCorrect: false }
            ]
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
        },
        associate: {
            items: [
                { identifier: 'item_1', text: 'Item 1' },
                { identifier: 'item_2', text: 'Item 2' },
                { identifier: 'item_3', text: 'Item 3' }
            ],
            correctPairs: [
                { sourceId: 'item_1', targetId: 'item_2' }
            ],
            maxAssociations: 1,
            minAssociations: 0
        },
        drawing: {
            canvasWidth: 600,
            canvasHeight: 400,
            backgroundImage: '',
            strokeColor: '#000000',
            strokeWidth: 2,
            tools: ['pen', 'line', 'rectangle', 'ellipse', 'eraser'],
            expectedDescription: 'Draw the requested diagram or shape.'
        }
    }
};

const GeneratePage: React.FC = () => {
    const [state, setState, clearState] = usePersistedState<BuilderState>('qti_builder_state', INITIAL_STATE);
    const [errors, setErrors] = useState<string[]>([]);
    const [toastMsg, setToastMsg] = useState('');
    const [fbOpen, setFbOpen] = useState(false);
    const toastTimerRef = useRef<number | undefined>(undefined);

    const showToast = (msg: string) => {
        setToastMsg(msg);
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(() => setToastMsg(''), 3500);
    };

    useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

    usePageMeta({
      title: 'Online QTI Generator | Build QTI Items Fast',
      description: 'Use the online QTI generator to build QTI items, map spreadsheet content, and export XML or JSON. A fast QTI converter for teams.',
      keywords: 'online QTI generator, QTI converter, convert CSV to QTI, QTI quiz tool, QTI builder, QTI XML',
      canonicalUrl: 'https://qti-player-phi.vercel.app/generate',
      ogTitle: 'Online QTI Generator | Build QTI Items Fast',
      ogDescription: 'Create QTI assessment items, validate content, and export XML or JSON in minutes.'
    });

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
        } else if (state.interactionType === 'inlineChoice') {
            const s = state.perType.inlineChoice;
            if (!s.template.trim()) errs.push('Template is required');
            const allBlanks = Object.values(s.blanks);
            if (allBlanks.length === 0) errs.push('At least one blank is required');
            allBlanks.forEach((blank: any) => {
                if (blank.options.length < 2) errs.push(`Blank ${blank.id}: at least 2 options required`);
                if (!blank.options.some((o: any) => o.isCorrect)) errs.push(`Blank ${blank.id}: at least one correct option required`);
            });
        } else if (state.interactionType === 'hottext') {
            const s = state.perType.hottext;
            if (!s.passage.trim()) errs.push('Passage is required');
            if (s.choices.length === 0) errs.push('At least one hottext choice is required');
            if (!s.choices.some((c: any) => c.isCorrect)) errs.push('At least one correct choice is required');
        } else if (state.interactionType === 'hotspot') {
            const s = state.perType.hotspot;
            if (!s.imageUrl) errs.push('Image URL is required');
            if (s.hotspots.length === 0) errs.push('At least one hotspot is required');
            if (!s.hotspots.some(h => h.isCorrect)) errs.push('At least one correct hotspot is required');
        } else if (state.interactionType === 'associate') {
            const s = state.perType.associate;
            if (s.items.length < 2) errs.push('At least 2 items are required for association');
            if (s.correctPairs.length === 0) errs.push('At least one correct pair is required');
        } else if (state.interactionType === 'drawing') {
            const s = state.perType.drawing;
            if (s.tools.length === 0) errs.push('At least one drawing tool must be enabled');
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
        if (shouldTriggerFeedback('qti_builder', 1, true)) setFbOpen(true);
    };

    const copyToClipboard = () => {
        void navigator.clipboard.writeText(xmlResult);
        showToast('XML copied to clipboard.');
        if (shouldTriggerFeedback('qti_builder', 1, true)) setFbOpen(true);
    };

    const openInRendererUrl = useMemo(() => {
        try {
            const bytes = new TextEncoder().encode(xmlResult);
            let bin = '';
            bytes.forEach(b => { bin += String.fromCharCode(b); });
            return `/render#qti=${encodeURIComponent(btoa(bin))}`;
        } catch {
            return '/render';
        }
    }, [xmlResult]);

    return (
        <div className="builder-page">
            <header className="builder-topbar">
                <div className="builder-topbar-left">
                    <Link to="/" className="x-home" aria-label="Back to homepage" title="Back to homepage">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M3 10.5 12 3l9 7.5" />
                            <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
                        </svg>
                    </Link>
                    <h1>QTI Builder</h1>
                </div>
                <div className="builder-topbar-actions">
                    <Link to={openInRendererUrl} className="btn-secondary">Preview in Renderer</Link>
                    <button type="button" className="btn-secondary" onClick={() => { clearState(); showToast('Builder reset.'); }}>Reset</button>
                </div>
            </header>

            <div className="builder-container">
                <div className="builder-column form-panel">
                    <div className="premium-card">
                        <div className="header-with-actions">
                            <h2>Item Configuration</h2>
                            <span className={`status-badge ${errors.length === 0 ? 'valid' : 'invalid'}`}>
                                {errors.length === 0 ? '✓ Valid' : `${errors.length} issue${errors.length === 1 ? '' : 's'}`}
                            </span>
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
                                        <option value="hottext">Hottext (Clickable Text)</option>
                                    </optgroup>
                                    <optgroup label="Graphic">
                                        <option value="hotspot">Hotspot</option>
                                        <option value="drawing">Drawing Interaction</option>
                                    </optgroup>
                                    <optgroup label="Ordering">
                                        <option value="order">Order Interaction</option>
                                    </optgroup>
                                    <optgroup label="Association">
                                        <option value="associate">Associate Interaction</option>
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
                            {state.interactionType === 'hottext' && (
                                <HottextBuilder
                                    state={state.perType.hottext}
                                    onChange={newState => setState({ ...state, perType: { ...state.perType, hottext: newState } })}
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
                            {state.interactionType === 'associate' && (
                                <AssociateBuilder
                                    state={state.perType.associate}
                                    onChange={newState => setState({ ...state, perType: { ...state.perType, associate: newState } })}
                                />
                            )}
                            {state.interactionType === 'drawing' && (
                                <DrawingBuilder
                                    state={state.perType.drawing}
                                    onChange={newState => setState({ ...state, perType: { ...state.perType, drawing: newState } })}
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
                                {errors.length === 0 ? '? Valid' : '� Invalid'}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="builder-column preview-panel">
                    <div className="premium-card sticky-preview">
                        <div className="preview-head">
                            <h2>Live XML Preview</h2>
                            <Link to={openInRendererUrl} className="btn-secondary">Open in Renderer</Link>
                        </div>
                        <XMLCodeEditor value={xmlResult} readOnly />
                    </div>
                </div>
            </div>
            <AdBanner slot="4444444444" format="horizontal" style={{ padding: '0 1rem' }} />
            <div className="builder-toast" role="status">{toastMsg}</div>
            <FeedbackModal open={fbOpen} onClose={() => setFbOpen(false)} tool="qti-builder" onNotify={showToast} />
        </div>
    );
};

export default GeneratePage;
