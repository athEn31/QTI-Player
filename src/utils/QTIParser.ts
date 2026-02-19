export interface QTIData {
    identifier?: string;
    title: string;
    itemBody: any[];
    interactions: any[];
    responseDeclarations: any[];
    modalFeedbacks: any[];
    outcomeDeclarations: any[];
    timeLimit?: number;
    styles?: string[];
    responseProcessingTemplate?: string;
    assessmentTest?: {
        title: string;
        sections: Array<{
            identifier: string;
            title: string;
            timeLimit?: number;
            itemIds: string[];
        }>;
        items: QTIData[];
    };
    sectionIdentifier?: string;
    sectionTitle?: string;
    sectionTimeLimit?: number;
}

export const parseQTI = (xml: string): QTIData => {
    // Pre-process XML to escape LaTeX ampersands
    // This fixes the issue where \begin{align} y &= x \end{align} fails XML parsing
    // We look for content inside \[ ... \] and $$ ... $$ and escape & to &amp;
    const sanitizedXml = xml.replace(/(\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$)/g, (match) => {
        return match.replace(/&/g, '&amp;');
    });

    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(sanitizedXml, 'text/xml');

    // Robust parsererror detection (works across Chrome, Safari, Firefox)
    const isError = xmlDoc.getElementsByTagName('parsererror').length > 0 ||
        xmlDoc.documentElement.nodeName === 'parsererror';

    if (isError) {
        const errorNode = xmlDoc.getElementsByTagName('parsererror')[0] || xmlDoc.documentElement;
        const errorText = errorNode.textContent || '';

        // Extract line number with broader regex
        const lineMatch = errorText.match(/(?:line|Line(?:\s+Number)?)\s*:?\s*(\d+)/i) ||
            errorText.match(/:(\d+):\d+/); // Fallback for some formats

        const lineNumber = lineMatch ? parseInt(lineMatch[1]) : undefined;

        const error = new Error('Invalid XML format') as any;
        error.lineNumber = lineNumber;
        error.details = errorText;
        throw error;
    }

    const getTag = (parent: Element | Document, tagName: string) => {
        const v2 = parent.getElementsByTagName(tagName)[0];
        if (v2) return v2;
        // Try v3 prefix
        return parent.getElementsByTagName(`qti-${tagName}`)[0];
    };

    const getTags = (parent: Element | Document, tagName: string) => {
        const v2 = Array.from(parent.getElementsByTagName(tagName));
        const v3 = Array.from(parent.getElementsByTagName(`qti-${tagName}`));
        return [...v2, ...v3];
    };

    const parseAssessmentItem = (assessmentItem: Element, sectionMeta?: { identifier: string; title: string; timeLimit?: number }): QTIData => {
        const identifier = assessmentItem.getAttribute('identifier') || undefined;
        const title = assessmentItem.getAttribute('title') || 'Untitled Question';
        const timeLimitTag = getTag(assessmentItem, 'time-limit') || getTag(assessmentItem, 'timeLimit');
        const timeLimit = timeLimitTag?.textContent ? parseInt(timeLimitTag.textContent) : undefined;

        // Body parsing - find all interactions and structure them
        const itemBody = getTag(assessmentItem, 'item-body') || getTag(assessmentItem, 'itemBody');

        // We'll treat itemBody content as a whole for now but identify interactions
        const bodyHTML = itemBody?.innerHTML || '';

        // Identify all interactions in the item
        const interactions = [
            ...getTags(assessmentItem, 'choice-interaction'),
            ...getTags(assessmentItem, 'choiceInteraction'),
            ...getTags(assessmentItem, 'text-entry-interaction'),
            ...getTags(assessmentItem, 'textEntryInteraction'),
            ...getTags(assessmentItem, 'inline-choice-interaction'),
            ...getTags(assessmentItem, 'inlineChoiceInteraction'),
            ...getTags(assessmentItem, 'order-interaction'),
            ...getTags(assessmentItem, 'orderInteraction'),
            ...getTags(assessmentItem, 'hottext-interaction'),
            ...getTags(assessmentItem, 'hottextInteraction'),
            ...getTags(assessmentItem, 'gap-match-interaction'),
            ...getTags(assessmentItem, 'gapMatchInteraction'),
            ...getTags(assessmentItem, 'match-interaction'),
            ...getTags(assessmentItem, 'matchInteraction'),
            ...getTags(assessmentItem, 'hotspot-interaction'),
            ...getTags(assessmentItem, 'hotspotInteraction'),
            ...getTags(assessmentItem, 'media-interaction'),
            ...getTags(assessmentItem, 'mediaInteraction'),
            ...getTags(assessmentItem, 'object'),
            ...getTags(assessmentItem, 'qti-object')
        ].map(interaction => {
            const type = interaction.tagName.toLowerCase().replace('qti-', '');
            let interactionData: any = {
                responseIdentifier: interaction.getAttribute('response-identifier') || interaction.getAttribute('responseIdentifier')
            };

            if (type.includes('choice-interaction') || type.includes('choiceinteraction')) {
                interactionData.orientation = interaction.getAttribute('orientation') || 'vertical';
                interactionData.maxChoices = parseInt(interaction.getAttribute('max-choices') || interaction.getAttribute('maxChoices') || '1', 10);
                interactionData.choices = getTags(interaction, 'simple-choice').concat(getTags(interaction, 'simpleChoice')).map(choice => ({
                    identifier: choice.getAttribute('identifier'),
                    content: choice.innerHTML
                }));
            } else if (type.includes('text-entry-interaction') || type.includes('textentryinteraction')) {
                interactionData.expectedLength = interaction.getAttribute('expected-length') || interaction.getAttribute('expectedLength');
                interactionData.caseSensitive = (interaction.getAttribute('case-sensitive') || interaction.getAttribute('caseSensitive')) === 'true';
                interactionData.baseType = interaction.getAttribute('base-type') || interaction.getAttribute('baseType');
            } else if (type.includes('media-interaction') || type.includes('mediainteraction')) {
                interactionData.data = interaction.getAttribute('data');
                interactionData.type = interaction.getAttribute('type');
                interactionData.width = interaction.getAttribute('width');
                interactionData.height = interaction.getAttribute('height');
            } else if (type === 'object') {
                interactionData.data = interaction.getAttribute('data');
                interactionData.type = interaction.getAttribute('type');
                interactionData.width = interaction.getAttribute('width');
                interactionData.height = interaction.getAttribute('height');
            } else if (type.includes('inline-choice-interaction') || type.includes('inlinechoiceinteraction')) {
                interactionData.inlineChoices = getTags(interaction, 'inline-choice').concat(getTags(interaction, 'inlineChoice')).map(choice => ({
                    identifier: choice.getAttribute('identifier'),
                    content: choice.innerHTML
                }));
            } else if (type.includes('order-interaction') || type.includes('orderinteraction')) {
                interactionData.choices = getTags(interaction, 'simple-choice').concat(getTags(interaction, 'simpleChoice')).map(choice => ({
                    identifier: choice.getAttribute('identifier'),
                    content: choice.innerHTML
                }));
            } else if (type.includes('hottext-interaction') || type.includes('hottextinteraction')) {
                interactionData.maxChoices = parseInt(interaction.getAttribute('max-choices') || interaction.getAttribute('maxChoices') || '1', 10);
                interactionData.hottextChoices = getTags(interaction, 'hottext-choice').concat(getTags(interaction, 'hottextChoice')).map(choice => ({
                    identifier: choice.getAttribute('identifier'),
                    content: choice.innerHTML
                }));
                interactionData.html = interaction.innerHTML;
            } else if (type.includes('gap-match-interaction') || type.includes('gapmatchinteraction')) {
                interactionData.gapTexts = getTags(interaction, 'gap-text').concat(getTags(interaction, 'gapText')).map(gap => ({
                    identifier: gap.getAttribute('identifier'),
                    content: gap.innerHTML
                }));
                interactionData.gapChoices = getTags(interaction, 'gap-choice').concat(getTags(interaction, 'gapChoice')).map(choice => ({
                    identifier: choice.getAttribute('identifier'),
                    content: choice.innerHTML
                }));
            } else if (type.includes('match-interaction') || type.includes('matchinteraction')) {
                const matchSets = getTags(interaction, 'simple-match-set').concat(getTags(interaction, 'simpleMatchSet'));
                const leftSet = matchSets[0];
                const rightSet = matchSets[1];
                interactionData.leftChoices = leftSet
                    ? getTags(leftSet, 'simple-associable-choice').concat(getTags(leftSet, 'simpleAssociableChoice')).map(choice => ({
                        identifier: choice.getAttribute('identifier'),
                        content: choice.innerHTML
                    }))
                    : [];
                interactionData.rightChoices = rightSet
                    ? getTags(rightSet, 'simple-associable-choice').concat(getTags(rightSet, 'simpleAssociableChoice')).map(choice => ({
                        identifier: choice.getAttribute('identifier'),
                        content: choice.innerHTML
                    }))
                    : [];
            }

            return { type, data: interactionData };
        });

        const responseProcessing = getTag(assessmentItem, 'response-processing') || getTag(assessmentItem, 'responseProcessing');
        const responseProcessingTemplate = responseProcessing?.getAttribute('template') || undefined;

        const toleranceById: Record<string, number> = {};
        if (responseProcessing) {
            const equals = getTags(responseProcessing, 'equal');
            equals.forEach(eq => {
                const tolAttr = eq.getAttribute('tolerance');
                const tol = tolAttr ? parseFloat(tolAttr) : NaN;
                if (!Number.isFinite(tol)) return;
                const variable = getTag(eq, 'variable');
                const id = variable?.getAttribute('identifier');
                if (id) toleranceById[id] = tol;
            });
        }

        // Response Declarations for scoring
        const responseDeclarations = getTags(assessmentItem, 'response-declaration').concat(getTags(assessmentItem, 'responseDeclaration')).map(rd => {
            const correctRoot = (getTag(rd, 'correct-response') || getTag(rd, 'correctResponse'));
            const values = correctRoot
                ? Array.from(correctRoot.getElementsByTagName('qti-value')).concat(Array.from(correctRoot.getElementsByTagName('value')))
                : [];
            const identifier = rd.getAttribute('identifier') || '';
            return {
                identifier,
                cardinality: rd.getAttribute('cardinality') || 'single',
                baseType: rd.getAttribute('base-type') || rd.getAttribute('baseType') || 'identifier',
                tolerance: toleranceById[identifier],
                correctResponses: values.map(v => (v.textContent || '').trim()).filter(v => v.length > 0)
            };
        });

        // Modal Feedback
        const modalFeedbacks = getTags(assessmentItem, 'modal-feedback').concat(getTags(assessmentItem, 'modalFeedback')).map(mf => ({
            outcomeIdentifier: mf.getAttribute('outcome-identifier') || mf.getAttribute('outcomeIdentifier'),
            identifier: mf.getAttribute('identifier'),
            content: mf.innerHTML
        }));

        // Extract styles
        const styles = getTags(xmlDoc, 'style').map(s => s.textContent || '');

        return {
            identifier,
            title,
            itemBody: [{ type: 'raw', content: bodyHTML }],
            interactions,
            responseDeclarations,
            modalFeedbacks,
            outcomeDeclarations: [],
            timeLimit,
            styles,
            responseProcessingTemplate,
            sectionIdentifier: sectionMeta?.identifier,
            sectionTitle: sectionMeta?.title,
            sectionTimeLimit: sectionMeta?.timeLimit
        };
    };

    const assessmentTest = getTag(xmlDoc, 'assessment-test') || getTag(xmlDoc, 'assessmentTest');
    if (assessmentTest) {
        const testTitle = assessmentTest.getAttribute('title') || 'Untitled Test';
        const sections = getTags(assessmentTest, 'assessment-section').concat(getTags(assessmentTest, 'assessmentSection'));
        const parsedSections: NonNullable<QTIData['assessmentTest']>['sections'] = [];
        const items: QTIData[] = [];

        const normalizedSections = sections.length > 0 ? sections : [assessmentTest];

        normalizedSections.forEach((section, idx) => {
            const sectionTitle = section.getAttribute('title') || `Section ${idx + 1}`;
            const sectionIdentifier = section.getAttribute('identifier') || `SECTION_${idx + 1}`;
            const timeLimitTag = getTag(section, 'time-limit') || getTag(section, 'timeLimit');
            const timeLimit = timeLimitTag?.textContent ? parseInt(timeLimitTag.textContent) : undefined;
            const itemIds: string[] = [];

            const assessmentItems = getTags(section, 'assessment-item').concat(getTags(section, 'assessmentItem'));
            assessmentItems.forEach((itemEl, itemIdx) => {
                const parsed = parseAssessmentItem(itemEl, { identifier: sectionIdentifier, title: sectionTitle, timeLimit });
                const itemId = itemEl.getAttribute('identifier') || `ITEM_${idx + 1}_${itemIdx + 1}`;
                if (!parsed.identifier) parsed.identifier = itemId;
                parsed.title = parsed.title || itemId;
                itemIds.push(itemId);
                items.push(parsed);
            });

            parsedSections.push({
                identifier: sectionIdentifier,
                title: sectionTitle,
                timeLimit,
                itemIds
            });
        });

        return {
            title: testTitle,
            itemBody: [],
            interactions: [],
            responseDeclarations: [],
            modalFeedbacks: [],
            outcomeDeclarations: [],
            assessmentTest: {
                title: testTitle,
                sections: parsedSections,
                items
            }
        };
    }

    const assessmentItem = getTag(xmlDoc, 'assessment-item') || getTag(xmlDoc, 'assessmentItem');
    if (!assessmentItem) {
        throw new Error('No <assessmentItem> or <qti-assessment-item> found');
    }

    return parseAssessmentItem(assessmentItem);
};
