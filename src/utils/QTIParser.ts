export interface QTIData {
    title: string;
    itemBody: any[];
    interactions: any[];
    responseDeclarations: any[];
    modalFeedbacks: any[];
    outcomeDeclarations: any[];
    timeLimit?: number;
    styles?: string[];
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

    const assessmentItem = getTag(xmlDoc, 'assessment-item') || getTag(xmlDoc, 'assessmentItem');
    if (!assessmentItem) {
        throw new Error('No <assessmentItem> or <qti-assessment-item> found');
    }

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
        ...getTags(assessmentItem, 'hottext-interaction'),
        ...getTags(assessmentItem, 'hottextInteraction'),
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
            interactionData.choices = getTags(interaction, 'simple-choice').concat(getTags(interaction, 'simpleChoice')).map(choice => ({
                identifier: choice.getAttribute('identifier'),
                content: choice.innerHTML
            }));
        } else if (type.includes('text-entry-interaction') || type.includes('textentryinteraction')) {
            interactionData.expectedLength = interaction.getAttribute('expected-length') || interaction.getAttribute('expectedLength');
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
        }

        return { type, data: interactionData };
    });

    // Response Declarations for scoring
    const responseDeclarations = getTags(assessmentItem, 'response-declaration').concat(getTags(assessmentItem, 'responseDeclaration')).map(rd => ({
        identifier: rd.getAttribute('identifier'),
        correctResponse: (getTag(rd, 'correct-response') || getTag(rd, 'correctResponse'))?.getElementsByTagName('qti-value')[0]?.textContent ||
            (getTag(rd, 'correct-response') || getTag(rd, 'correctResponse'))?.getElementsByTagName('value')[0]?.textContent
    }));

    // Modal Feedback
    const modalFeedbacks = getTags(assessmentItem, 'modal-feedback').concat(getTags(assessmentItem, 'modalFeedback')).map(mf => ({
        outcomeIdentifier: mf.getAttribute('outcome-identifier') || mf.getAttribute('outcomeIdentifier'),
        identifier: mf.getAttribute('identifier'),
        content: mf.innerHTML
    }));

    // Extract styles
    const styles = getTags(xmlDoc, 'style').map(s => s.textContent || '');

    return {
        title,
        itemBody: [{ type: 'raw', content: bodyHTML }],
        interactions,
        responseDeclarations,
        modalFeedbacks,
        outcomeDeclarations: [],
        timeLimit,
        styles
    };
};
