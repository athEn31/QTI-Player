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
    const [selectedAssociateSource, setSelectedAssociateSource] = useState<Record<string, string | null>>({});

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
        // index.html sets the configuration before the async MathJax script loads.
        const mathJax = (window as Window & {
            MathJax?: { typesetPromise?: () => Promise<void> };
        }).MathJax;
        mathJax?.typesetPromise?.().catch(error => {
            console.warn('MathJax could not typeset the preview', error);
        });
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

        if (type.includes('associate-interaction') || type.includes('associateinteraction')) {
            const userPairs = Array.isArray(userResponse) ? userResponse : [];
            const correctPairs = corrects.map((c: string) => {
                const [id1, id2] = c.split(' ');
                return [id1, id2].sort().join(' ');
            });
            
            // Check if user pairs match correct pairs (set comparison)
            if (userPairs.length !== correctPairs.length) return false;
            const userSet = new Set(userPairs.map((p: any) => {
                const [id1, id2] = p.split(' ');
                return [id1, id2].sort().join(' ');
            }));
            return correctPairs.every((p: any) => userSet.has(p));
        }

        if (type.includes('order-interaction') || type.includes('orderinteraction')) {
            const userArr = Array.isArray(userResponse) ? userResponse : [];
            if (userArr.length !== corrects.length) return false;
            return userArr.every((v: string, idx: number) => v === corrects[idx]);
        }

        if (type.includes('hotspot-interaction') || type.includes('hotspotinteraction')) {
            const userArr = Array.isArray(userResponse) ? userResponse : [];
            const maxChoices = interaction?.data?.maxChoices || 1;
            if (maxChoices > 1 || cardinality === 'multiple') {
                return compareSets(userArr, corrects);
            }
            // Single choice - exact match
            if (userArr.length !== corrects.length) return false;
            return userArr.length > 0 && userArr[0] === corrects[0];
        }

        // Drawing interactions are manually graded; auto-score as correct if any drawing was made
        if (type.includes('drawing-interaction') || type.includes('drawinginteraction')) {
            return userResponse !== undefined && userResponse !== null && userResponse.toString().trim() !== '';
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

    const renderInlineChoiceInteraction = (interaction: any, _index: number) => {
        const id = interaction.data.responseIdentifier;
        const choices = interaction.data.inlineChoices || [];
        
        console.log(`renderInlineChoiceInteraction called for ${id}:`, {
            choices: choices.length,
            choiceData: choices,
            interactionData: interaction.data
        });
        
        if (choices.length === 0) {
            console.warn(`InlineChoice ${id}: No choices found!`);
            return <span style={{ color: 'red' }}>ERROR: No choices</span>;
        }
        
        return (
            <select
                key={`select_${id}`}
                className="qti-inline-select"
                disabled={inputDisabled}
                value={activeResponses[id] || ''}
                onChange={(e) => updateResponsesPartial({ [id]: e.target.value })}
                style={{ minWidth: '150px' }}
            >
                <option value="">-- Select --</option>
                {choices.map((choice: any, idx: number) => {
                    const optionText = choice.content.replace(/<[^>]*>/g, '');
                    console.log(`  Option ${idx}: id=${choice.identifier}, text=${optionText}`);
                    return (
                        <option key={`${id}_opt_${idx}`} value={choice.identifier}>
                            {optionText}
                        </option>
                    );
                })}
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

    const renderAssociateInteraction = (interaction: any, index: number) => {
        const id = interaction.data.responseIdentifier;
        const pairs = Array.isArray(activeResponses[id]) ? activeResponses[id] : [];
        const choices = interaction.data.choices || [];
        const maxAssociations = interaction.data.maxAssociations || 1;
        const selectedSource = selectedAssociateSource[id] || null;
        const svgRef = React.useRef<SVGSVGElement>(null);
        const containerRef = React.useRef<HTMLDivElement>(null);

        React.useEffect(() => {
            if (!svgRef.current || !containerRef.current) return;
            
            const container = containerRef.current;
            const drawLines = () => {
                const width = container.offsetWidth;
                const height = container.offsetHeight;
                
                if (width <= 0 || height <= 0) {
                    // Container not ready yet, try again
                    setTimeout(drawLines, 100);
                    return;
                }
                
                svgRef.current!.setAttribute('width', width.toString());
                svgRef.current!.setAttribute('height', height.toString());
                svgRef.current!.setAttribute('viewBox', `0 0 ${width} ${height}`);
                
                // Clear previous lines
                while (svgRef.current!.firstChild) {
                    svgRef.current!.removeChild(svgRef.current!.firstChild);
                }

                // Draw lines for each pair
                pairs.forEach((pair: string) => {
                    const [id1, id2] = pair.split(' ');
                    const elem1 = document.getElementById(`associate-item-${id1}`);
                    const elem2 = document.getElementById(`associate-item-${id2}`);
                    
                    if (!elem1 || !elem2) return;

                    const containerRect = container.getBoundingClientRect();
                    const elem1Rect = elem1.getBoundingClientRect();
                    const elem2Rect = elem2.getBoundingClientRect();

                    // Calculate relative positions within the container
                    const x1 = elem1Rect.right - containerRect.left;
                    const y1 = elem1Rect.top - containerRect.top + elem1Rect.height / 2;
                    const x2 = elem2Rect.left - containerRect.left;
                    const y2 = elem2Rect.top - containerRect.top + elem2Rect.height / 2;

                    // Create line element
                    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                    line.setAttribute('x1', x1.toString());
                    line.setAttribute('y1', y1.toString());
                    line.setAttribute('x2', x2.toString());
                    line.setAttribute('y2', y2.toString());
                    line.setAttribute('stroke', '#4caf50');
                    line.setAttribute('stroke-width', '2');
                    line.setAttribute('stroke-dasharray', '5,5');

                    svgRef.current!.appendChild(line);
                });
            };
            
            drawLines();
        }, [pairs]);

        const togglePair = (choice1Id: string, choice2Id: string) => {
            if (inputDisabled) return;
            
            // Normalize pair order (always sort alphabetically)
            const [first, second] = [choice1Id, choice2Id].sort();
            const pairStr = `${first} ${second}`;
            const existingIdx = pairs.findIndex((p: string) => p === pairStr);
            
            if (existingIdx > -1) {
                // Remove pair
                updateResponsesPartial({ [id]: pairs.filter((_: any, i: number) => i !== existingIdx) });
            } else {
                // Add pair if under maxAssociations
                if (pairs.length < maxAssociations) {
                    updateResponsesPartial({ [id]: [...pairs, pairStr] });
                }
            }
            setSelectedAssociateSource({ ...selectedAssociateSource, [id]: null });
        };

        const getConnectedItem = (itemId: string) => {
            const pair = pairs.find(p => {
                const [id1, id2] = p.split(' ');
                return id1 === itemId || id2 === itemId;
            });
            if (!pair) return null;
            const [id1, id2] = pair.split(' ');
            return id1 === itemId ? id2 : id1;
        };

        // Split choices into left and right halves for two-column layout
        const midpoint = Math.ceil(choices.length / 2);
        const leftChoices = choices.slice(0, midpoint);
        const rightChoices = choices.slice(midpoint);

        return (
            <div key={index} className="qti-associate">
                <div className="associate-instructions">
                    Click items to create connections (max {maxAssociations} pair{maxAssociations > 1 ? 's' : ''})
                </div>
                <div className="associate-two-column-wrapper" ref={containerRef}>
                    <svg
                        ref={svgRef}
                        className="connection-lines-svg"
                    />
                    <div className="associate-two-column">
                        <div className="associate-column left-column">
                        {leftChoices.map((choice: any, _idx: number) => {
                            const connected = getConnectedItem(choice.identifier);
                            return (
                                <div
                                    id={`associate-item-${choice.identifier}`}
                                    key={choice.identifier}
                                    className={`associate-item ${selectedSource === choice.identifier ? 'selected' : ''} ${connected ? 'connected' : ''}`}
                                    onClick={() => {
                                        if (inputDisabled) return;
                                        if (selectedSource === choice.identifier) {
                                            setSelectedAssociateSource({ ...selectedAssociateSource, [id]: null });
                                        } else if (selectedSource === null) {
                                            setSelectedAssociateSource({ ...selectedAssociateSource, [id]: choice.identifier });
                                        } else if (selectedSource !== choice.identifier) {
                                            togglePair(selectedSource, choice.identifier);
                                        }
                                    }}
                                    style={{
                                        cursor: inputDisabled ? 'default' : 'pointer',
                                        opacity: selectedSource && selectedSource !== choice.identifier ? 0.6 : 1
                                    }}
                                >
                                    <span className="item-circle">○</span>
                                    <span className="item-content" dangerouslySetInnerHTML={{ __html: choice.content }} />
                                </div>
                            );
                        })}
                    </div>

                    <div className="associate-column right-column">
                        {rightChoices.map((choice: any, _idx: number) => {
                            const connected = getConnectedItem(choice.identifier);
                            return (
                                <div
                                    id={`associate-item-${choice.identifier}`}
                                    key={choice.identifier}
                                    className={`associate-item ${selectedSource === choice.identifier ? 'selected' : ''} ${connected ? 'connected' : ''}`}
                                    onClick={() => {
                                        if (inputDisabled) return;
                                        if (selectedSource === choice.identifier) {
                                            setSelectedAssociateSource({ ...selectedAssociateSource, [id]: null });
                                        } else if (selectedSource === null) {
                                            setSelectedAssociateSource({ ...selectedAssociateSource, [id]: choice.identifier });
                                        } else if (selectedSource !== choice.identifier) {
                                            togglePair(selectedSource, choice.identifier);
                                        }
                                    }}
                                    style={{
                                        cursor: inputDisabled ? 'default' : 'pointer',
                                        opacity: selectedSource && selectedSource !== choice.identifier ? 0.6 : 1
                                    }}
                                >
                                    <span className="item-content" dangerouslySetInnerHTML={{ __html: choice.content }} />
                                    <span className="item-circle">○</span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className="associate-pairs-list">
                    <div className="pairs-header">Connections ({pairs.length}/{maxAssociations}):</div>
                    {pairs.length === 0 ? (
                        <div className="no-pairs">No connections yet. Click two items to connect them.</div>
                    ) : (
                        <ul className="pairs-list">
                            {pairs.map((pair: string, pidx: number) => {
                                const [id1, id2] = pair.split(' ');
                                const choice1 = choices.find((c: any) => c.identifier === id1);
                                const choice2 = choices.find((c: any) => c.identifier === id2);
                                return (
                                    <li key={pidx} className="pair-item">
                                        <span className="pair-number">{pidx + 1}.</span>
                                        <span className="pair-content">{choice1?.content} ↔ {choice2?.content}</span>
                                        {!inputDisabled && (
                                            <button
                                                className="btn-icon delete-pair"
                                                onClick={() => togglePair(id1, id2)}
                                                title="Remove connection"
                                            >
                                                ×
                                            </button>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
                </div>
            </div>
        );
    };

    const renderHotspotInteraction = (interaction: any, index: number) => {
        const id = interaction.data.responseIdentifier;
        const selected = Array.isArray(activeResponses[id]) ? activeResponses[id] : [];
        const maxChoices = interaction.data.maxChoices || 1;
        const hotspots = interaction.data.hotspots || [];
        const imageUrl = interaction.data.objectData;
        const imageWidth = interaction.data.objectWidth || '100%';
        const imageHeight = interaction.data.objectHeight || 'auto';

        const isPointInShape = (x: number, y: number, shape: string, coords: string): boolean => {
            const coord = coords.split(',').map(Number);
            
            if (shape === 'rect' && coord.length >= 4) {
                return x >= coord[0] && x <= coord[2] && y >= coord[1] && y <= coord[3];
            }
            if (shape === 'circle' && coord.length >= 3) {
                const dist = Math.sqrt((x - coord[0]) ** 2 + (y - coord[1]) ** 2);
                return dist <= coord[2];
            }
            if (shape === 'poly' && coord.length >= 6) {
                // Simple point-in-polygon using ray casting
                const points = [];
                for (let i = 0; i < coord.length; i += 2) {
                    points.push({ x: coord[i], y: coord[i + 1] });
                }
                let inside = false;
                for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
                    if ((points[i].y > y) !== (points[j].y > y) &&
                        x < (points[j].x - points[i].x) * (y - points[i].y) / (points[j].y - points[i].y) + points[i].x) {
                        inside = !inside;
                    }
                }
                return inside;
            }
            return false;
        };

        const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
            if (inputDisabled) return;
            const img = e.currentTarget;
            const rect = img.getBoundingClientRect();
            const x = Math.round((e.clientX - rect.left) * (img.naturalWidth / rect.width));
            const y = Math.round((e.clientY - rect.top) * (img.naturalHeight / rect.height));

            for (const hotspot of hotspots) {
                if (isPointInShape(x, y, hotspot.shape, hotspot.coords)) {
                    const hsId = hotspot.identifier;
                    if (maxChoices === 1) {
                        updateResponsesPartial({ [id]: [hsId] });
                    } else {
                        const newSelected = selected.includes(hsId)
                            ? selected.filter((s: string) => s !== hsId)
                            : selected.length < maxChoices ? [...selected, hsId] : selected;
                        updateResponsesPartial({ [id]: newSelected });
                    }
                    break;
                }
            }
        };

        return (
            <div key={index} className="qti-hotspot">
                {imageUrl && (
                    <div className="hotspot-container">
                        <img
                            src={imageUrl}
                            alt="Hotspot"
                            onClick={handleImageClick}
                            style={{
                                width: imageWidth,
                                height: imageHeight,
                                cursor: inputDisabled ? 'default' : 'pointer',
                                display: 'block'
                            }}
                        />
                        <div className="hotspot-selection-info">
                            Selected: {selected.length} / {maxChoices} hotspot{maxChoices > 1 ? 's' : ''}
                        </div>
                    </div>
                )}
            </div>
        );
    };

    const renderDrawingInteraction = (interaction: any, index: number) => {
        const id = interaction.data.responseIdentifier;
        const canvasWidth = interaction.data.canvasWidth || 600;
        const canvasHeight = interaction.data.canvasHeight || 400;
        const backgroundImage = interaction.data.backgroundImage || '';
        const tools: string[] = interaction.data.tools || ['pen', 'line', 'rectangle', 'ellipse', 'eraser'];

        const canvasRef = React.useRef<HTMLCanvasElement>(null);
        const [activeTool, setActiveTool] = React.useState<string>('pen');
        const [strokeColor, setStrokeColor] = React.useState('#000000');
        const [strokeWidth, setStrokeWidth] = React.useState(2);
        const drawingState = React.useRef<{
            isDrawing: boolean;
            startPos: { x: number; y: number } | null;
            snapshot: ImageData | null;
        }>({ isDrawing: false, startPos: null, snapshot: null });

        React.useEffect(() => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            // Only init if no drawing data has been saved yet
            const existing = activeResponses[id];
            if (existing) {
                const img = new Image();
                img.onload = () => ctx.drawImage(img, 0, 0);
                img.src = existing;
                return;
            }

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvasWidth, canvasHeight);
            if (backgroundImage) {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => {
                    ctx.drawImage(img, 0, 0, canvasWidth, canvasHeight);
                };
                img.src = backgroundImage;
            }
        }, []);

        const getPos = (e: React.MouseEvent<HTMLCanvasElement>) => {
            const rect = canvasRef.current!.getBoundingClientRect();
            const scaleX = canvasWidth / rect.width;
            const scaleY = canvasHeight / rect.height;
            return {
                x: (e.clientX - rect.left) * scaleX,
                y: (e.clientY - rect.top) * scaleY,
            };
        };

        const saveCanvas = () => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const dataUrl = canvas.toDataURL('image/png');
            updateResponsesPartial({ [id]: dataUrl });
        };

        const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
            if (inputDisabled) return;
            const ctx = canvasRef.current?.getContext('2d');
            if (!ctx) return;
            drawingState.current.isDrawing = true;
            const pos = getPos(e);
            drawingState.current.startPos = pos;

            if (activeTool === 'pen' || activeTool === 'eraser') {
                ctx.beginPath();
                ctx.moveTo(pos.x, pos.y);
                ctx.strokeStyle = activeTool === 'eraser' ? '#ffffff' : strokeColor;
                ctx.lineWidth = activeTool === 'eraser' ? strokeWidth * 3 : strokeWidth;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
            }

            if (['line', 'rectangle', 'ellipse'].includes(activeTool)) {
                drawingState.current.snapshot = ctx.getImageData(0, 0, canvasWidth, canvasHeight);
            }
        };

        const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
            if (!drawingState.current.isDrawing || inputDisabled) return;
            const ctx = canvasRef.current?.getContext('2d');
            if (!ctx) return;
            const pos = getPos(e);
            const start = drawingState.current.startPos;
            const snap = drawingState.current.snapshot;

            if (activeTool === 'pen' || activeTool === 'eraser') {
                ctx.lineTo(pos.x, pos.y);
                ctx.stroke();
            } else if (start && snap) {
                ctx.putImageData(snap, 0, 0);
                ctx.strokeStyle = strokeColor;
                ctx.lineWidth = strokeWidth;
                ctx.lineCap = 'round';

                if (activeTool === 'line') {
                    ctx.beginPath();
                    ctx.moveTo(start.x, start.y);
                    ctx.lineTo(pos.x, pos.y);
                    ctx.stroke();
                } else if (activeTool === 'rectangle') {
                    ctx.beginPath();
                    ctx.strokeRect(start.x, start.y, pos.x - start.x, pos.y - start.y);
                } else if (activeTool === 'ellipse') {
                    const cx = (start.x + pos.x) / 2;
                    const cy = (start.y + pos.y) / 2;
                    const rx = Math.abs(pos.x - start.x) / 2;
                    const ry = Math.abs(pos.y - start.y) / 2;
                    ctx.beginPath();
                    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
                    ctx.stroke();
                }
            }
        };

        const handleMouseUp = () => {
            drawingState.current.isDrawing = false;
            drawingState.current.startPos = null;
            drawingState.current.snapshot = null;
            saveCanvas();
        };

        const handleClear = () => {
            const ctx = canvasRef.current?.getContext('2d');
            if (!ctx) return;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvasWidth, canvasHeight);
            if (backgroundImage) {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => ctx.drawImage(img, 0, 0, canvasWidth, canvasHeight);
                img.src = backgroundImage;
            }
            updateResponsesPartial({ [id]: '' });
        };

        return (
            <div key={index} className="qti-drawing">
                <div className="drawing-toolbar">
                    {tools.map((tool: string) => (
                        <button
                            key={tool}
                            className={`drawing-tool-btn ${activeTool === tool ? 'active' : ''}`}
                            onClick={() => setActiveTool(tool)}
                            disabled={inputDisabled}
                        >
                            {tool.charAt(0).toUpperCase() + tool.slice(1)}
                        </button>
                    ))}
                    <div className="drawing-toolbar-separator" />
                    <input
                        type="color"
                        value={strokeColor}
                        onChange={e => setStrokeColor(e.target.value)}
                        disabled={inputDisabled}
                        className="drawing-color-picker"
                        title="Stroke color"
                    />
                    <input
                        type="range"
                        min="1"
                        max="20"
                        value={strokeWidth}
                        onChange={e => setStrokeWidth(parseInt(e.target.value))}
                        disabled={inputDisabled}
                        className="drawing-width-slider"
                        title="Stroke width"
                    />
                    <span className="drawing-width-label">{strokeWidth}px</span>
                    <div className="drawing-toolbar-separator" />
                    <button
                        className="drawing-tool-btn clear-btn"
                        onClick={handleClear}
                        disabled={inputDisabled}
                    >
                        Clear
                    </button>
                </div>
                <canvas
                    ref={canvasRef}
                    width={canvasWidth}
                    height={canvasHeight}
                    className="drawing-canvas"
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                    style={{ cursor: inputDisabled ? 'default' : 'crosshair' }}
                />
            </div>
        );
    };

    const renderContentWithInteractions = () => {
        if (!activeData?.itemBody?.length) return null;
        const rawHTML = activeData.itemBody[0].content;
        console.log('Raw HTML content:', rawHTML);
        console.log('Interactions to replace:', activeData.interactions.map((i: any) => ({ type: i.type, id: i.data.responseIdentifier })));
        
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
            const before = processedHTML;
            processedHTML = processedHTML.replace(regex, `__INTERACTION_${id}__`);
            if (before !== processedHTML) {
                console.log(`✓ Replaced ${type} (${id})`);
            } else {
                console.warn(`✗ Failed to replace ${type} (${id})`);
                console.log('Regex pattern:', regex);
                console.log('Looking in content:', processedHTML);
            }
        });

        const parts = processedHTML.split(/(__INTERACTION_.*?__)/g);
        console.log('Processed parts:', parts);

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
                    const isAssociate = type.includes('associate-interaction') || type.includes('associateinteraction');
                    const isOrder = type.includes('order-interaction') || type.includes('orderinteraction');
                    const isHotspot = type.includes('hotspot-interaction') || type.includes('hotspotinteraction');
                    const isDrawing = type.includes('drawing-interaction') || type.includes('drawinginteraction');
                    const isMedia = type.includes('media-interaction') || type.includes('mediainteraction') || type === 'object';

                    if (isMCQ) {
                        console.log('Rendering MCQ:', id);
                        return renderMCQInteraction(interaction, index);
                    }

                    if (isText) {
                        console.log('Rendering TextEntry:', id);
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
                        console.log('Rendering InlineChoice:', id, 'with choices:', interaction.data.inlineChoices);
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

                    if (isAssociate) {
                        return renderAssociateInteraction(interaction, index);
                    }

                    if (isOrder) {
                        return renderOrderInteraction(interaction, index);
                    }

                    if (isHotspot) {
                        return renderHotspotInteraction(interaction, index);
                    }

                    if (isDrawing) {
                        return renderDrawingInteraction(interaction, index);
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
            // Use a fragment-like wrapper that preserves the original flow.
            // If the part contains block elements (p, div, table, etc.) we must
            // NOT wrap in <span> because that creates invalid HTML and forces
            // inline layout.  A lightweight <span> with display:contents keeps
            // the DOM valid while being invisible to layout.
            const hasBlock = /<(p|div|table|ul|ol|h[1-6]|blockquote|section|figure|pre)(\s|>)/i.test(part);
            if (hasBlock) {
                return <div key={index} style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: part }} />;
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

        if (type.includes('drawing-interaction') || type.includes('drawinginteraction')) {
            return val !== undefined && val !== null && val.toString().trim() !== '';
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
