import React, { useState, useEffect } from 'react';
import './QTIPlayer.css';

interface QTIPlayerProps {
    data: any;
}

const QTIPlayer: React.FC<QTIPlayerProps> = ({ data }) => {
    const [timeLeft, setTimeLeft] = useState<number | null>(data.timeLimit || null);
    const [responses, setResponses] = useState<Record<string, any>>({});
    const [score, setScore] = useState<number>(0);
    const [submitted, setSubmitted] = useState(false);
    const [showFeedback, setShowFeedback] = useState(false);

    useEffect(() => {
        // MathJax typesetting if available
        if ((window as any).MathJax) {
            (window as any).MathJax.typesetPromise();
        }
    }, [submitted, data]);

    useEffect(() => {
        if (timeLeft === null || timeLeft <= 0 || submitted) return;

        const timer = setInterval(() => {
            setTimeLeft(prev => (prev !== null && prev > 0 ? prev - 1 : 0));
        }, 1000);

        return () => clearInterval(timer);
    }, [timeLeft, submitted]);

    const handleSubmit = () => {
        let correctCount = 0;
        const totalInteractions = data.responseDeclarations?.length || 0;

        data.responseDeclarations?.forEach((rd: any) => {
            const userResponse = responses[rd.identifier];
            if (userResponse?.toString().trim() === rd.correctResponse?.toString().trim()) {
                correctCount++;
            }
        });

        const calculatedScore = totalInteractions > 0
            ? Math.round((correctCount / totalInteractions) * 100)
            : 0;

        setScore(calculatedScore);
        setSubmitted(true);
        if (calculatedScore < 100) {
            setShowFeedback(true);
        }
    };

    const handleReset = () => {
        setResponses({});
        setScore(0);
        setSubmitted(false);
        setShowFeedback(false);
        setTimeLeft(data.timeLimit || null);
    };

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    const renderContentWithInteractions = () => {
        const rawHTML = data.itemBody[0].content;
        let processedHTML = rawHTML;

        // Replace interaction tags with markers
        data.interactions.forEach((interaction: any) => {
            const id = interaction.data.responseIdentifier;
            const type = interaction.type.toLowerCase();
            // Match both self-closing and block-level tags with children
            const regex = new RegExp(
                `<qti-${type}[^>]*response-identifier="${id}"[^>]*>([\\s\\S]*?)<\/qti-${type}>|` +
                `<qti-${type}[^>]*response-identifier="${id}"[^>]*\/>|` +
                `<${interaction.type}[^>]*responseIdentifier="${id}"[^>]*>([\\s\\S]*?)<\/${interaction.type}>|` +
                `<${interaction.type}[^>]*responseIdentifier="${id}"[^>]*\/>`,
                'g'
            );
            processedHTML = processedHTML.replace(regex, `__INTERACTION_${id}__`);
        });

        const parts = processedHTML.split(/(__INTERACTION_.*?__)/g);

        return parts.map((part: string, index: number) => {
            if (part.startsWith('__INTERACTION_') && part.endsWith('__')) {
                const id = part.replace('__INTERACTION_', '').replace('__', '');
                const interaction = data.interactions.find((i: any) => i.data.responseIdentifier === id);

                if (interaction) {
                    const type = interaction.type.toLowerCase();
                    const isText = type.includes('text-entry-interaction') || type.includes('textentryinteraction');
                    const isMedia = type.includes('media-interaction') || type.includes('mediainteraction') || type === 'object';

                    if (isText) {
                        return (
                            <input
                                key={index}
                                type="text"
                                className="qti-text-input inline"
                                disabled={submitted}
                                value={responses[id] || ''}
                                onChange={(e) => setResponses({ ...responses, [id]: e.target.value })}
                                placeholder="..."
                                style={{ width: `${(interaction.data.expectedLength || 5) * 1.2}ch` }}
                            />
                        );
                    }

                    if (isMedia) {
                        const isImage = interaction.data.type?.includes('image') || /\.(jpg|jpeg|png|gif|svg)$/i.test(interaction.data.data || '');
                        if (isImage) {
                            return (
                                <div key={index} className="qti-media-container">
                                    <img
                                        src={interaction.data.data}
                                        alt="QTI Media"
                                        style={{
                                            maxWidth: '100%',
                                            width: interaction.data.width || 'auto',
                                            height: interaction.data.height || 'auto'
                                        }}
                                    />
                                </div>
                            );
                        }
                    }
                    // For MCQ and others that are usually blocks, we can decide to keep them in the layer or render here
                    // If we want them here, we'd need to handle block/inline distinction
                }
                // If we found a marker but no matching interaction component to render,
                // we should return null to hide the marker itself.
                return null;
            }
            return <span key={index} dangerouslySetInnerHTML={{ __html: part }} />;
        });
    };

    const isSubmitDisabled = data.interactions.some((interaction: any) => {
        const id = interaction.data.responseIdentifier;
        const val = responses[id];
        return val === undefined || val === null || val.toString().trim() === '';
    });

    return (
        <div className="qti-player-container" id="qti-player-root">
            {/* Inject QTI-defined styles */}
            {data.styles && data.styles.map((style: string, i: number) => (
                <style key={i} dangerouslySetInnerHTML={{ __html: style }} />
            ))}

            <div className="qti-player-header">
                {timeLeft !== null && (
                    <div className={`qti-timer ${timeLeft < 30 ? 'low' : ''}`}>
                        Time Remaining: {formatTime(timeLeft)}
                    </div>
                )}
            </div>

            <div className="qti-content">
                <div className="qti-rendered-body">
                    {renderContentWithInteractions()}
                </div>

                <div className="interactions-layer">
                    {data.interactions.map((interaction: any, idx: number) => {
                        const isMCQ = interaction.type.includes('choice-interaction') || interaction.type.includes('choiceinteraction');
                        const isText = interaction.type.includes('text-entry-interaction') || interaction.type.includes('textentryinteraction');
                        // We only render block-level interactions in the layer if they weren't rendered inline
                        // For now, let's treat MCQ as block-only and Text as inline-only
                        if (isMCQ) {
                            const orientation = interaction.data.orientation || 'vertical';
                            return (
                                <div key={idx} className={`interaction-container ${orientation}`}>
                                    <div className="choice-list">
                                        {interaction.data.choices.map((choice: any) => (
                                            <div
                                                key={choice.identifier}
                                                className={`simple-choice ${responses[interaction.data.responseIdentifier] === choice.identifier ? 'selected' : ''}`}
                                                onClick={() => !submitted && setResponses({ ...responses, [interaction.data.responseIdentifier]: choice.identifier })}
                                            >
                                                <span className="choice-radio"></span>
                                                <div dangerouslySetInnerHTML={{ __html: choice.content }} />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        }
                        // Text interactions are now rendered inline by renderContentWithInteractions
                        if (isText) {
                            return null; // Do not render text inputs here
                        }
                        return null;
                    })}
                </div>
            </div>

            {!submitted ? (
                <button
                    className="btn-primary submit-btn"
                    onClick={handleSubmit}
                    disabled={isSubmitDisabled}
                    style={{ opacity: isSubmitDisabled ? 0.5 : 1, cursor: isSubmitDisabled ? 'not-allowed' : 'pointer' }}
                >
                    Submit Answer
                </button>
            ) : (
                <div className={`qti-results ${score < 100 ? 'incorrect' : 'correct'}`}>
                    <h4>Results</h4>
                    <div className="score-display">Your Score: {score}%</div>

                    {showFeedback && data.modalFeedbacks?.length > 0 && (
                        <div className="modal-feedback-display">
                            {data.modalFeedbacks.map((mf: any, i: number) => (
                                <div key={i} className="feedback-item" dangerouslySetInnerHTML={{ __html: mf.content }} />
                            ))}
                        </div>
                    )}

                    <button className="btn-primary" onClick={handleReset}>Try Again</button>
                </div>
            )}
        </div>
    );
};

export default QTIPlayer;
