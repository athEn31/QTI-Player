import React, { useState, useEffect } from 'react';
import './QTIPlayer.css';

interface QTIPlayerProps {
    data: any;
}

const QTIPlayer: React.FC<QTIPlayerProps> = ({ data }) => {
    const isTest = !!data.assessmentTest;
    const testItems = isTest ? data.assessmentTest.items : [data];

    const [currentIndex, setCurrentIndex] = useState(0);
    const [timeLeft, setTimeLeft] = useState<number | null>(data.timeLimit || null);
    const [timeLeftBySection, setTimeLeftBySection] = useState<Record<string, number>>({});

    const [responses, setResponses] = useState<Record<string, any>>({});
    const [responsesByItem, setResponsesByItem] = useState<Record<string, Record<string, any>>>({});

    const [score, setScore] = useState<number>(0);
    const [scoresByItem, setScoresByItem] = useState<Record<string, number>>({});

    const [submitted, setSubmitted] = useState(false);
    const [submittedItems, setSubmittedItems] = useState<Record<string, boolean>>({});

    const [showFeedback, setShowFeedback] = useState(false);
    const [showFeedbackByItem, setShowFeedbackByItem] = useState<Record<string, boolean>>({});

    const [perInteractionCorrect, setPerInteractionCorrect] = useState<Record<string, boolean>>({});
    const [perCorrectByItem, setPerCorrectByItem] = useState<Record<string, Record<string, boolean>>>({});

    const [testSubmitted, setTestSubmitted] = useState(false);
    const [reviewMode, setReviewMode] = useState(false);

    const activeData = testItems[currentIndex] || {
        itemBody: [],
        interactions: [],
        responseDeclarations: [],
        modalFeedbacks: [],
        title: ''
    };
    const activeItemId = activeData?.identifier || `item_${currentIndex + 1}`;
    const activeResponses = isTest ? (responsesByItem[activeItemId] || {}) : responses;
    const activeSubmitted = isTest ? !!submittedItems[activeItemId] : submitted;
    const activeScore = isTest ? (scoresByItem[activeItemId] || 0) : score;
    const activePerCorrect = isTest ? (perCorrectByItem[activeItemId] || {}) : perInteractionCorrect;
    const activeShowFeedback = isTest ? (showFeedbackByItem[activeItemId] || false) : showFeedback;

    const inputDisabled = activeSubmitted || (isTest && testSubmitted);
    const sectionId = activeData?.sectionIdentifier;
    const sectionTitle = activeData?.sectionTitle;

    useEffect(() => {
        // MathJax typesetting if available
        if ((window as any).MathJax) {
            (window as any).MathJax.typesetPromise();
        }
    }, [activeSubmitted, activeData]);

    useEffect(() => {
        // Initialize responses for order interactions so users can reorder immediately
        const orderInteractions = activeData?.interactions?.filter((i: any) => {
            const t = (i.type || '').toLowerCase();
            return t.includes('order-interaction') || t.includes('orderinteraction');
        }) || [];
        if (orderInteractions.length === 0) return;

        if (isTest) {
            setResponsesByItem(prev => {
                const current = prev[activeItemId] || {};
                const next = { ...current };
                let changed = false;
                orderInteractions.forEach((interaction: any) => {
                    const id = interaction.data.responseIdentifier;
                    if (!next[id]) {
                        next[id] = (interaction.data.choices || []).map((c: any) => c.identifier);
                        changed = true;
                    }
                });
                return changed ? { ...prev, [activeItemId]: next } : prev;
            });
        } else {
            setResponses(prev => {
                const next = { ...prev };
                let changed = false;
                orderInteractions.forEach((interaction: any) => {
                    const id = interaction.data.responseIdentifier;
                    if (!next[id]) {
                        next[id] = (interaction.data.choices || []).map((c: any) => c.identifier);
                        changed = true;
                    }
                });
                return changed ? next : prev;
            });
        }
    }, [activeData, activeItemId, isTest]);

    useEffect(() => {
        if (!isTest) {
            setTimeLeft(data.timeLimit || null);
            return;
        }

        const sectionLimit = activeData?.sectionTimeLimit;
        if (sectionId && sectionLimit) {
            setTimeLeftBySection(prev => {
                if (prev[sectionId] === undefined) {
                    return { ...prev, [sectionId]: sectionLimit };
                }
                return prev;
            });
            const existing = timeLeftBySection[sectionId];
            setTimeLeft(existing !== undefined ? existing : sectionLimit);
        } else {
            setTimeLeft(activeData?.timeLimit || null);
        }
    }, [isTest, data, activeData, sectionId, timeLeftBySection]);

    useEffect(() => {
        if (timeLeft === null || timeLeft <= 0 || activeSubmitted || (isTest && testSubmitted)) return;

        const timer = setInterval(() => {
            setTimeLeft(prev => {
                if (prev === null) return null;
                const next = prev > 0 ? prev - 1 : 0;
                if (isTest && sectionId && activeData?.sectionTimeLimit) {
                    setTimeLeftBySection(map => ({ ...map, [sectionId]: next }));
                }
                return next;
            });
        }, 1000);

        return () => clearInterval(timer);
    }, [timeLeft, activeSubmitted, isTest, sectionId, activeData]);

    const normalizeString = (val: any, caseSensitive: boolean) => {
        const str = (val ?? '').toString().trim();
        return caseSensitive ? str : str.toLowerCase();
    };

    const asNumber = (val: any) => {
        const num = parseFloat((val ?? '').toString().trim());
        return Number.isFinite(num) ? num : null;
    };

    const compareSets = (a: string[], b: string[]) => {
        const setA = new Set(a.map(v => v.trim()));
        const setB = new Set(b.map(v => v.trim()));
        if (setA.size !== setB.size) return false;
        for (const v of setA) if (!setB.has(v)) return false;
        return true;
    };

    const updateResponsesPartial = (partial: Record<string, any>) => {
        if (isTest) {
            setResponsesByItem(prev => ({
                ...prev,
                [activeItemId]: { ...(prev[activeItemId] || {}), ...partial }
            }));
        } else {
            setResponses(prev => ({ ...prev, ...partial }));
        }
    };

    const buildPairMap = (pairs: string[], leftIds: string[], rightIds: string[]) => {
        const map: Record<string, string> = {};
        pairs.forEach(pair => {
            const parts = pair.split(/\s+/).filter(Boolean);
            if (parts.length < 2) return;
            const [a, b] = parts;
            const aIsLeft = leftIds.includes(a);
            const bIsLeft = leftIds.includes(b);
            const aIsRight = rightIds.includes(a);
            const bIsRight = rightIds.includes(b);

            if (aIsLeft && bIsRight) map[a] = b;
            else if (bIsLeft && aIsRight) map[b] = a;
            else map[a] = b;
        });
        return map;
    };

    const evaluateResponse = (rd: any, interaction: any, userResponse: any) => {
        if (!rd) return false;
        const corrects = rd.correctResponses || [];
        const type = (interaction?.type || '').toLowerCase();
        const cardinality = (rd.cardinality || 'single').toLowerCase();

        if (type.includes('choice-interaction') || type.includes('choiceinteraction')) {
            const maxChoices = interaction?.data?.maxChoices || 1;
            if (maxChoices > 1 || cardinality === 'multiple') {
                const userArr = Array.isArray(userResponse) ? userResponse : [];
                return compareSets(userArr, corrects);
            }
            const userStr = normalizeString(userResponse, true);
            return corrects.some((c: string) => normalizeString(c, true) === userStr);
        }

        if (type.includes('text-entry-interaction') || type.includes('textentryinteraction')) {
            const caseSensitive = interaction?.data?.caseSensitive ?? true;
            const baseType = (rd.baseType || interaction?.data?.baseType || '').toLowerCase();
            const numeric = baseType === 'float' || baseType === 'integer';
            if (numeric) {
                const userNum = asNumber(userResponse);
                if (userNum === null) return false;
                const tol = typeof rd.tolerance === 'number' ? rd.tolerance : 0;
                return corrects.some((c: string) => {
                    const correctNum = asNumber(c);
                    if (correctNum === null) return false;
                    return Math.abs(userNum - correctNum) <= tol;
                });
            }
            const userStr = normalizeString(userResponse, caseSensitive);
            return corrects.some((c: string) => normalizeString(c, caseSensitive) === userStr);
        }

        if (type.includes('inline-choice-interaction') || type.includes('inlinechoiceinteraction')) {
            const userStr = normalizeString(userResponse, true);
            return corrects.some((c: string) => normalizeString(c, true) === userStr);
        }

        if (type.includes('hottext-interaction') || type.includes('hottextinteraction')) {
            const maxChoices = interaction?.data?.maxChoices || 1;
            if (maxChoices > 1 || cardinality === 'multiple') {
                const userArr = Array.isArray(userResponse) ? userResponse : [];
                return compareSets(userArr, corrects);
            }
            const userStr = normalizeString(userResponse, true);
            return corrects.some((c: string) => normalizeString(c, true) === userStr);
        }

        if (type.includes('gap-match-interaction') || type.includes('gapmatchinteraction')) {
            const gapTexts = (interaction?.data?.gapTexts || []).map((g: any) => g.identifier);
            const gapChoices = (interaction?.data?.gapChoices || []).map((g: any) => g.identifier);
            const correctMap = buildPairMap(corrects, gapTexts, gapChoices);
            const userMap = userResponse || {};
            return gapTexts.every((id: string) => userMap[id] && userMap[id] === correctMap[id]);
        }

        if (type.includes('match-interaction') || type.includes('matchinteraction')) {
            const leftIds = (interaction?.data?.leftChoices || []).map((c: any) => c.identifier);
            const rightIds = (interaction?.data?.rightChoices || []).map((c: any) => c.identifier);
            const correctMap = buildPairMap(corrects, leftIds, rightIds);
            const userMap = userResponse || {};
            return leftIds.every((id: string) => userMap[id] && userMap[id] === correctMap[id]);
        }

        if (type.includes('order-interaction') || type.includes('orderinteraction')) {
            const userArr = Array.isArray(userResponse) ? userResponse : [];
            if (userArr.length !== corrects.length) return false;
            return userArr.every((v: string, idx: number) => v === corrects[idx]);
        }

        if (cardinality === 'multiple' || cardinality === 'ordered') {
            const userArr = Array.isArray(userResponse) ? userResponse : [];
            return compareSets(userArr, corrects);
        }

        const userStr = normalizeString(userResponse, true);
        return corrects.some((c: string) => normalizeString(c, true) === userStr);
    };

    const handleSubmit = () => {
        let correctCount = 0;
        const totalInteractions = activeData.responseDeclarations?.length || 0;
        const per: Record<string, boolean> = {};

        activeData.responseDeclarations?.forEach((rd: any) => {
            const interaction = activeData.interactions.find((i: any) => i.data.responseIdentifier === rd.identifier);
            const userResponse = activeResponses[rd.identifier];
            const isCorrect = evaluateResponse(rd, interaction, userResponse);
            per[rd.identifier] = isCorrect;
            if (isCorrect) correctCount++;
        });

        const calculatedScore = totalInteractions > 0
            ? Math.round((correctCount / totalInteractions) * 100)
            : 0;

        if (isTest) {
            setPerCorrectByItem(prev => ({ ...prev, [activeItemId]: per }));
            setScoresByItem(prev => ({ ...prev, [activeItemId]: calculatedScore }));
            setSubmittedItems(prev => ({ ...prev, [activeItemId]: true }));
            if (calculatedScore < 100) {
                setShowFeedbackByItem(prev => ({ ...prev, [activeItemId]: true }));
            }
        } else {
            setPerInteractionCorrect(per);
            setScore(calculatedScore);
            setSubmitted(true);
            if (calculatedScore < 100) {
                setShowFeedback(true);
            }
        }
    };

    const handleReset = () => {
        if (isTest) {
            setResponsesByItem(prev => ({ ...prev, [activeItemId]: {} }));
            setScoresByItem(prev => ({ ...prev, [activeItemId]: 0 }));
            setSubmittedItems(prev => ({ ...prev, [activeItemId]: false }));
            setPerCorrectByItem(prev => ({ ...prev, [activeItemId]: {} }));
            setShowFeedbackByItem(prev => ({ ...prev, [activeItemId]: false }));
            setTimeLeft(activeData?.timeLimit || null);
        } else {
            setResponses({});
            setScore(0);
            setSubmitted(false);
            setShowFeedback(false);
            setTimeLeft(data.timeLimit || null);
        }
    };

    const handleSubmitTest = () => {
        const nextScores: Record<string, number> = { ...scoresByItem };
        const nextPerCorrect: Record<string, Record<string, boolean>> = { ...perCorrectByItem };
        const nextSubmitted: Record<string, boolean> = { ...submittedItems };
        const nextShowFeedback: Record<string, boolean> = { ...showFeedbackByItem };

        testItems.forEach((item: any) => {
            const itemId = item.identifier || '';
            const itemResponses = responsesByItem[itemId] || {};
            let correctCount = 0;
            const total = item.responseDeclarations?.length || 0;
            const per: Record<string, boolean> = {};

            item.responseDeclarations?.forEach((rd: any) => {
                const interaction = item.interactions.find((i: any) => i.data.responseIdentifier === rd.identifier);
                const userResponse = itemResponses[rd.identifier];
                const isCorrect = evaluateResponse(rd, interaction, userResponse);
                per[rd.identifier] = isCorrect;
                if (isCorrect) correctCount++;
            });

            const itemScore = total > 0 ? Math.round((correctCount / total) * 100) : 0;
            nextScores[itemId] = itemScore;
            nextPerCorrect[itemId] = per;
            nextSubmitted[itemId] = true;
            if (itemScore < 100) nextShowFeedback[itemId] = true;
        });

        setScoresByItem(nextScores);
        setPerCorrectByItem(nextPerCorrect);
        setSubmittedItems(nextSubmitted);
        setShowFeedbackByItem(nextShowFeedback);
        setTestSubmitted(true);
    };

    const buildResults = () => {
        if (!isTest) {
            return {
                type: 'assessmentItem',
                title: activeData.title,
                identifier: activeData.identifier,
                score,
                responses,
                perInteractionCorrect
            };
        }

        return {
            type: 'assessmentTest',
            title: data.assessmentTest.title,
            items: testItems.map((item: any) => {
                const id = item.identifier || '';
                return {
                    identifier: id,
                    title: item.title,
                    score: scoresByItem[id] || 0,
                    responses: responsesByItem[id] || {},
                    perInteractionCorrect: perCorrectByItem[id] || {}
                };
            })
        };
    };

    const downloadFile = (filename: string, content: string, mime = 'text/plain') => {
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    };

    const downloadResultsJSON = () => {
        const results = buildResults();
        downloadFile('qti_results.json', JSON.stringify(results, null, 2), 'application/json');
    };

    const downloadResultsCSV = () => {
        const results = buildResults();
        const rows: string[][] = [];

        if (results.type === 'assessmentItem') {
            rows.push(['item_identifier', 'interaction', 'response', 'correct']);
            Object.entries(results.responses || {}).forEach(([id, resp]) => {
                const ok = results.perInteractionCorrect?.[id] ? 'true' : 'false';
                rows.push([results.identifier || '', id, JSON.stringify(resp), ok]);
            });
        } else {
            rows.push(['item_identifier', 'interaction', 'response', 'correct']);
            results.items.forEach((item: any) => {
                Object.entries(item.responses || {}).forEach(([id, resp]) => {
                    const ok = item.perInteractionCorrect?.[id] ? 'true' : 'false';
                    rows.push([item.identifier || '', id, JSON.stringify(resp), ok]);
                });
            });
        }

        const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
        downloadFile('qti_results.csv', csv, 'text/csv');
    };

    useEffect(() => {
        if (timeLeft === 0 && !activeSubmitted && !(isTest && testSubmitted)) {
            handleSubmit();
        }
    }, [timeLeft, activeSubmitted, isTest, testSubmitted]);

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    const renderMCQInteraction = (interaction: any, index: number) => {
        const id = interaction.data.responseIdentifier;
        const orientation = interaction.data.orientation || 'vertical';
        const maxChoices = interaction.data.maxChoices || 1;
        const selected = activeResponses[id];
        const selectedArray = Array.isArray(selected) ? selected : [];

        const toggleChoice = (choiceId: string) => {
            if (inputDisabled) return;
            if (maxChoices > 1) {
                const exists = selectedArray.includes(choiceId);
                const next = exists ? selectedArray.filter((v: string) => v !== choiceId) : [...selectedArray, choiceId];
                updateResponsesPartial({ [id]: next });
            } else {
                updateResponsesPartial({ [id]: choiceId });
            }
        };

        const isSelected = (choiceId: string) => {
            return maxChoices > 1 ? selectedArray.includes(choiceId) : selected === choiceId;
        };

        return (
            <div key={index} className={`interaction-container ${orientation}`}>
                <div className="choice-list">
                    {interaction.data.choices.map((choice: any) => (
                        <div
                            key={choice.identifier}
                            className={`simple-choice ${isSelected(choice.identifier) ? 'selected' : ''}`}
                            onClick={() => toggleChoice(choice.identifier)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    toggleChoice(choice.identifier);
                                }
                            }}
                            role="button"
                            tabIndex={0}
                            aria-pressed={isSelected(choice.identifier)}
                        >
                            <span className="choice-radio"></span>
                            <div dangerouslySetInnerHTML={{ __html: choice.content }} />
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    const renderInlineChoiceInteraction = (interaction: any, index: number) => {
        const id = interaction.data.responseIdentifier;
        const choices = interaction.data.inlineChoices || [];
        return (
            <select
                key={index}
                className="qti-inline-select"
                disabled={inputDisabled}
                value={activeResponses[id] || ''}
                onChange={(e) => updateResponsesPartial({ [id]: e.target.value })}
            >
                <option value="">Select...</option>
                {choices.map((choice: any) => (
                    <option key={choice.identifier} value={choice.identifier}>
                        {choice.content.replace(/<[^>]*>/g, '')}
                    </option>
                ))}
            </select>
        );
    };

    const renderHottextInteraction = (interaction: any, index: number) => {
        const id = interaction.data.responseIdentifier;
        const maxChoices = interaction.data.maxChoices || 1;
        const selected = activeResponses[id];
        const selectedArray = Array.isArray(selected) ? selected : [];
        const choiceMap: Record<string, string> = {};
        (interaction.data.hottextChoices || []).forEach((c: any) => {
            choiceMap[c.identifier] = c.content;
        });

        const toggleHottext = (choiceId: string) => {
            if (inputDisabled) return;
            if (maxChoices > 1) {
                const exists = selectedArray.includes(choiceId);
                const next = exists ? selectedArray.filter((v: string) => v !== choiceId) : [...selectedArray, choiceId];
                updateResponsesPartial({ [id]: next });
            } else {
                updateResponsesPartial({ [id]: choiceId });
            }
        };

        let html = interaction.data.html || '';
        html = html.replace(/<qti-prompt[^>]*>/g, '').replace(/<\/qti-prompt>/g, '');
        html = html.replace(/<prompt[^>]*>/g, '').replace(/<\/prompt>/g, '');
        (interaction.data.hottextChoices || []).forEach((c: any) => {
            const re = new RegExp(
                `<qti-hottext-choice[^>]*identifier="${c.identifier}"[^>]*>[\\s\\S]*?<\\/qti-hottext-choice>|` +
                `<hottextChoice[^>]*identifier="${c.identifier}"[^>]*>[\\s\\S]*?<\\/hottextChoice>`,
                'g'
            );
            html = html.replace(re, `__HOTTEXT_${c.identifier}__`);
        });

        const parts = html.split(/(__HOTTEXT_.*?__)/g);
        return (
            <div key={index} className="qti-hottext">
                {parts.map((part: string, i: number) => {
                    if (part.startsWith('__HOTTEXT_') && part.endsWith('__')) {
                        const choiceId = part.replace('__HOTTEXT_', '').replace('__', '');
                        const isSelected = maxChoices > 1 ? selectedArray.includes(choiceId) : selected === choiceId;
                        return (
                            <span
                                key={`${choiceId}-${i}`}
                                className={`hottext-choice ${isSelected ? 'selected' : ''}`}
                                onClick={() => toggleHottext(choiceId)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        toggleHottext(choiceId);
                                    }
                                }}
                                role="button"
                                tabIndex={0}
                                aria-pressed={isSelected}
                                dangerouslySetInnerHTML={{ __html: choiceMap[choiceId] || choiceId }}
                            />
                        );
                    }
                    return <span key={i} dangerouslySetInnerHTML={{ __html: part }} />;
                })}
            </div>
        );
    };

    const renderGapMatchInteraction = (interaction: any, index: number) => {
        const id = interaction.data.responseIdentifier;
        const gapTexts = interaction.data.gapTexts || [];
        const gapChoices = interaction.data.gapChoices || [];
        const current = activeResponses[id] || {};
        return (
            <div key={index} className="qti-gapmatch">
                {gapTexts.map((gap: any) => (
                    <div key={gap.identifier} className="gap-row">
                        <span className="gap-label" dangerouslySetInnerHTML={{ __html: gap.content }} />
                        <select
                            className="qti-inline-select"
                            disabled={inputDisabled}
                            value={current[gap.identifier] || ''}
                            onChange={(e) => {
                                updateResponsesPartial({
                                    [id]: { ...current, [gap.identifier]: e.target.value }
                                });
                            }}
                        >
                            <option value="">Select...</option>
                            {gapChoices.map((choice: any) => (
                                <option key={choice.identifier} value={choice.identifier}>
                                    {choice.content.replace(/<[^>]*>/g, '')}
                                </option>
                            ))}
                        </select>
                    </div>
                ))}
            </div>
        );
    };

    const renderMatchInteraction = (interaction: any, index: number) => {
        const id = interaction.data.responseIdentifier;
        const leftChoices = interaction.data.leftChoices || [];
        const rightChoices = interaction.data.rightChoices || [];
        const current = activeResponses[id] || {};
        return (
            <div key={index} className="qti-match">
                {leftChoices.map((left: any) => (
                    <div key={left.identifier} className="match-row">
                        <span className="match-left" dangerouslySetInnerHTML={{ __html: left.content }} />
                        <select
                            className="qti-inline-select"
                            disabled={inputDisabled}
                            value={current[left.identifier] || ''}
                            onChange={(e) => {
                                updateResponsesPartial({
                                    [id]: { ...current, [left.identifier]: e.target.value }
                                });
                            }}
                        >
                            <option value="">Match to...</option>
                            {rightChoices.map((right: any) => (
                                <option key={right.identifier} value={right.identifier}>
                                    {right.content.replace(/<[^>]*>/g, '')}
                                </option>
                            ))}
                        </select>
                    </div>
                ))}
            </div>
        );
    };

    const renderOrderInteraction = (interaction: any, index: number) => {
        const id = interaction.data.responseIdentifier;
        const list = Array.isArray(activeResponses[id]) ? activeResponses[id] : [];
        const choices = interaction.data.choices || [];
        const move = (from: number, dir: 'up' | 'down') => {
            if (inputDisabled) return;
            const next = [...list];
            const to = dir === 'up' ? from - 1 : from + 1;
            if (to < 0 || to >= next.length) return;
            [next[from], next[to]] = [next[to], next[from]];
            updateResponsesPartial({ [id]: next });
        };

        return (
            <div key={index} className="qti-order">
                {list.map((choiceId: string, idx: number) => {
                    const choice = choices.find((c: any) => c.identifier === choiceId);
                    return (
                        <div key={choiceId} className="order-row">
                            <div className="order-controls">
                                <button className="btn-icon" onClick={() => move(idx, 'up')} disabled={idx === 0}>Up</button>
                                <button className="btn-icon" onClick={() => move(idx, 'down')} disabled={idx === list.length - 1}>Down</button>
                            </div>
                            <span className="order-index">{idx + 1}.</span>
                            <span className="order-item" dangerouslySetInnerHTML={{ __html: choice?.content || choiceId }} />
                        </div>
                    );
                })}
            </div>
        );
    };

    const renderContentWithInteractions = () => {
        if (!activeData?.itemBody?.length) return null;
        const rawHTML = activeData.itemBody[0].content;
        let processedHTML = rawHTML;

        // Replace interaction tags with markers
        activeData.interactions.forEach((interaction: any) => {
            const id = interaction.data.responseIdentifier;
            const type = interaction.type.toLowerCase();
            // Match both self-closing and block-level tags with children
            const regex = new RegExp(
                `<qti-${type}[^>]*response-identifier="${id}"[^>]*>([\\s\\S]*?)<\\/qti-${type}>|` +
                `<qti-${type}[^>]*response-identifier="${id}"[^>]*\\/>|` +
                `<${interaction.type}[^>]*responseIdentifier="${id}"[^>]*>([\\s\\S]*?)<\\/${interaction.type}>|` +
                `<${interaction.type}[^>]*responseIdentifier="${id}"[^>]*\\/>`,
                'gi'
            );
            processedHTML = processedHTML.replace(regex, `__INTERACTION_${id}__`);
        });

        const parts = processedHTML.split(/(__INTERACTION_.*?__)/g);

        return parts.map((part: string, index: number) => {
            if (part.startsWith('__INTERACTION_') && part.endsWith('__')) {
                const id = part.replace('__INTERACTION_', '').replace('__', '');
                const interaction = activeData.interactions.find((i: any) => i.data.responseIdentifier === id);

                if (interaction) {
                    const type = interaction.type.toLowerCase();
                    const isMCQ = type.includes('choice-interaction') || type.includes('choiceinteraction');
                    const isText = type.includes('text-entry-interaction') || type.includes('textentryinteraction');
                    const isInline = type.includes('inline-choice-interaction') || type.includes('inlinechoiceinteraction');
                    const isHottext = type.includes('hottext-interaction') || type.includes('hottextinteraction');
                    const isGapMatch = type.includes('gap-match-interaction') || type.includes('gapmatchinteraction');
                    const isMatch = type.includes('match-interaction') || type.includes('matchinteraction');
                    const isOrder = type.includes('order-interaction') || type.includes('orderinteraction');
                    const isMedia = type.includes('media-interaction') || type.includes('mediainteraction') || type === 'object';

                    if (isMCQ) {
                        return renderMCQInteraction(interaction, index);
                    }

                    if (isText) {
                        return (
                            <input
                                key={index}
                                type="text"
                                className="qti-text-input inline"
                                disabled={inputDisabled}
                                value={activeResponses[id] || ''}
                                onChange={(e) => updateResponsesPartial({ [id]: e.target.value })}
                                placeholder="..."
                                style={{ width: `${(interaction.data.expectedLength || 5) * 1.2}ch` }}
                            />
                        );
                    }

                    if (isInline) {
                        return renderInlineChoiceInteraction(interaction, index);
                    }

                    if (isHottext) {
                        return renderHottextInteraction(interaction, index);
                    }

                    if (isGapMatch) {
                        return renderGapMatchInteraction(interaction, index);
                    }

                    if (isMatch) {
                        return renderMatchInteraction(interaction, index);
                    }

                    if (isOrder) {
                        return renderOrderInteraction(interaction, index);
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
                }
                // If we found a marker but no matching interaction component to render,
                // we should return null to hide the marker itself.
                return null;
            }
            return <span key={index} dangerouslySetInnerHTML={{ __html: part }} />;
        });
    };

    const isInteractionAnswered = (interaction: any) => {
        const id = interaction.data.responseIdentifier;
        const val = activeResponses[id];
        const type = (interaction.type || '').toLowerCase();

        if (type.includes('choice-interaction') || type.includes('choiceinteraction')) {
            const maxChoices = interaction.data.maxChoices || 1;
            if (maxChoices > 1) return Array.isArray(val) && val.length > 0;
            return val !== undefined && val !== null && val.toString().trim() !== '';
        }

        if (type.includes('text-entry-interaction') || type.includes('textentryinteraction')) {
            return val !== undefined && val !== null && val.toString().trim() !== '';
        }

        if (type.includes('inline-choice-interaction') || type.includes('inlinechoiceinteraction')) {
            return val !== undefined && val !== null && val.toString().trim() !== '';
        }

        if (type.includes('hottext-interaction') || type.includes('hottextinteraction')) {
            const maxChoices = interaction.data.maxChoices || 1;
            if (maxChoices > 1) return Array.isArray(val) && val.length > 0;
            return val !== undefined && val !== null && val.toString().trim() !== '';
        }

        if (type.includes('gap-match-interaction') || type.includes('gapmatchinteraction')) {
            const gapTexts = interaction.data.gapTexts || [];
            return gapTexts.every((g: any) => val && val[g.identifier]);
        }

        if (type.includes('match-interaction') || type.includes('matchinteraction')) {
            const left = interaction.data.leftChoices || [];
            return left.every((c: any) => val && val[c.identifier]);
        }

        if (type.includes('order-interaction') || type.includes('orderinteraction')) {
            const choices = interaction.data.choices || [];
            return Array.isArray(val) && val.length === choices.length;
        }

        return true;
    };

    const isSubmitDisabled = activeData?.interactions?.some((interaction: any) => !isInteractionAnswered(interaction)) ?? true;

    const totalItems = testItems.length;
    const answeredCount = isTest ? Object.values(submittedItems).filter(Boolean).length : (submitted ? 1 : 0);
    const overallScore = isTest
        ? Math.round(testItems.reduce((sum: number, item: any) => {
            const id = item.identifier || '';
            return sum + (scoresByItem[id] || 0);
        }, 0) / Math.max(1, totalItems))
        : score;

    if (isTest && testItems.length === 0) {
        return (
            <div className="qti-player-container" id="qti-player-root">
                <div className="empty-preview">
                    <p>No items found in this assessment test.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="qti-player-container" id="qti-player-root">
            {/* Inject QTI-defined styles */}
            {activeData.styles && activeData.styles.map((style: string, i: number) => (
                <style key={i} dangerouslySetInnerHTML={{ __html: style }} />
            ))}

            {isTest && (
                <div className="test-header">
                    <div className="test-info">
                        <h3 className="test-title">{data.assessmentTest.title}</h3>
                        <div className="test-meta">
                            Section: {sectionTitle || '—'} • Item {currentIndex + 1} of {totalItems} • Answered {answeredCount}/{totalItems}
                        </div>
                    </div>
                    <div className="test-actions">
                        <button className="btn-secondary" onClick={() => setCurrentIndex(i => Math.max(0, i - 1))} disabled={currentIndex === 0}>Prev</button>
                        <button className="btn-secondary" onClick={() => setCurrentIndex(i => Math.min(totalItems - 1, i + 1))} disabled={currentIndex === totalItems - 1}>Next</button>
                        {!testSubmitted && (
                            <button className="btn-primary" onClick={handleSubmit} disabled={isSubmitDisabled || activeSubmitted}>Submit Item</button>
                        )}
                        {!testSubmitted && (
                            <button className="btn-secondary" onClick={handleSubmitTest} disabled={answeredCount === 0}>Submit Test</button>
                        )}
                        {testSubmitted && (
                            <button className="btn-secondary" onClick={() => setReviewMode(v => !v)}>
                                {reviewMode ? 'Exit Review' : 'Review Mode'}
                            </button>
                        )}
                    </div>
                </div>
            )}

            <div className="qti-player-header">
                {timeLeft !== null && (
                    <div className={`qti-timer ${timeLeft < 30 ? 'low' : ''}`}>
                        Time Remaining: {formatTime(timeLeft)}
                    </div>
                )}
            </div>

            <div className="qti-content">
                {activeData.title && <h3 className="qti-item-title">{activeData.title}</h3>}
                <div className="qti-rendered-body">
                    {renderContentWithInteractions()}
                </div>
            </div>

            {!isTest && !submitted && (
                <button
                    className="btn-primary submit-btn"
                    onClick={handleSubmit}
                    disabled={isSubmitDisabled}
                    style={{ opacity: isSubmitDisabled ? 0.5 : 1, cursor: isSubmitDisabled ? 'not-allowed' : 'pointer' }}
                >
                    Submit Answer
                </button>
            )}

            {!isTest && submitted && (
                <div className={`qti-results ${score < 100 ? 'incorrect' : 'correct'}`}>
                    <h4>Results</h4>
                    <div className="score-display">Your Score: {score}%</div>

                    {Object.keys(perInteractionCorrect).length > 0 && (
                        <div className="per-interaction-feedback">
                            {Object.entries(perInteractionCorrect).map(([id, ok]) => (
                                <div key={id} className={`feedback-pill ${ok ? 'ok' : 'no'}`}>
                                    {id}: {ok ? 'Correct' : 'Incorrect'}
                                </div>
                            ))}
                        </div>
                    )}

                    {showFeedback && activeData.modalFeedbacks?.length > 0 && (
                        <div className="modal-feedback-display">
                            {activeData.modalFeedbacks.map((mf: any, i: number) => (
                                <div key={i} className="feedback-item" dangerouslySetInnerHTML={{ __html: mf.content }} />
                            ))}
                        </div>
                    )}

                    <div className="result-actions">
                        <button className="btn-secondary" onClick={downloadResultsJSON}>Download JSON</button>
                        <button className="btn-secondary" onClick={downloadResultsCSV}>Download CSV</button>
                    </div>

                    <button className="btn-primary" onClick={handleReset}>Try Again</button>
                </div>
            )}

            {isTest && activeSubmitted && (!testSubmitted || reviewMode) && (
                <div className={`qti-results ${activeScore < 100 ? 'incorrect' : 'correct'}`}>
                    <h4>Item Results</h4>
                    <div className="score-display">Item Score: {activeScore}%</div>

                    {Object.keys(activePerCorrect).length > 0 && (
                        <div className="per-interaction-feedback">
                            {Object.entries(activePerCorrect).map(([id, ok]) => (
                                <div key={id} className={`feedback-pill ${ok ? 'ok' : 'no'}`}>
                                    {id}: {ok ? 'Correct' : 'Incorrect'}
                                </div>
                            ))}
                        </div>
                    )}

                    {activeShowFeedback && activeData.modalFeedbacks?.length > 0 && (
                        <div className="modal-feedback-display">
                            {activeData.modalFeedbacks.map((mf: any, i: number) => (
                                <div key={i} className="feedback-item" dangerouslySetInnerHTML={{ __html: mf.content }} />
                            ))}
                        </div>
                    )}

                    <div className="result-actions">
                        <button className="btn-secondary" onClick={downloadResultsJSON}>Download JSON</button>
                        <button className="btn-secondary" onClick={downloadResultsCSV}>Download CSV</button>
                    </div>

                    <button className="btn-secondary" onClick={handleReset}>Reset Item</button>
                </div>
            )}

            {isTest && testSubmitted && (
                <div className="qti-results test-summary">
                    <h4>Test Summary</h4>
                    <div className="score-display">Overall Score: {overallScore}%</div>
                    <div className="summary-meta">Answered {answeredCount}/{totalItems}</div>
                    <div className="result-actions">
                        <button className="btn-secondary" onClick={downloadResultsJSON}>Download JSON</button>
                        <button className="btn-secondary" onClick={downloadResultsCSV}>Download CSV</button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default QTIPlayer;
