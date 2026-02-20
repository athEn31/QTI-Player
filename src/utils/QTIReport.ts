export interface QTIReport {
    errors: string[];
    warnings: string[];
    supportedInteractions: string[];
    unsupportedInteractions: string[];
    stats: {
        hasAssessmentTest: boolean;
        itemCount: number;
        interactionCount: number;
        responseDeclarationCount: number;
    };
}

const SUPPORTED_INTERACTIONS = new Set([
    'choice-interaction',
    'text-entry-interaction',
    'inline-choice-interaction',
    'hottext-interaction',
    'gap-match-interaction',
    'match-interaction',
    'order-interaction',
    'hotspot-interaction',
    'drawing-interaction',
    'media-interaction'
]);

const normalizeTag = (tag: string) => {
    const lower = tag.toLowerCase().replace(/^qti-/, '');
    const withHyphen = lower.replace(/([a-z])([a-z]+)interaction/, '$1$2-interaction');
    return withHyphen;
};

export const analyzeQTI = (xml: string, parsed: any | null): QTIReport => {
    const errors: string[] = [];
    const warnings: string[] = [];

    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, 'text/xml');
    const isError = doc.getElementsByTagName('parsererror').length > 0 || doc.documentElement.nodeName === 'parsererror';
    if (isError) {
        errors.push('XML parsing error detected. Fix XML syntax before running compliance checks.');
    }

    const hasAssessmentTest = doc.getElementsByTagName('assessmentTest').length > 0 ||
        doc.getElementsByTagName('assessment-test').length > 0 ||
        doc.getElementsByTagName('qti-assessment-test').length > 0;

    const assessmentItems = doc.getElementsByTagName('assessmentItem');
    const assessmentItemsAlt = doc.getElementsByTagName('assessment-item');
    const itemCount = assessmentItems.length + assessmentItemsAlt.length;

    if (!hasAssessmentTest && itemCount === 0) {
        errors.push('No assessment item or assessment test found.');
    }

    const interactionElements = Array.from(doc.getElementsByTagName('*')).filter((el) => {
        const name = el.tagName.toLowerCase();
        return name.includes('interaction') || name.endsWith('interaction');
    });

    const interactionTags = interactionElements.map(el => normalizeTag(el.tagName));
    const supported = Array.from(new Set(interactionTags.filter(t => SUPPORTED_INTERACTIONS.has(t))));
    const unsupported = Array.from(new Set(interactionTags.filter(t => !SUPPORTED_INTERACTIONS.has(t))));

    if (unsupported.length > 0) {
        warnings.push(`Unsupported interaction types detected: ${unsupported.join(', ')}`);
    }

    const responseDecls = doc.getElementsByTagName('responseDeclaration').length +
        doc.getElementsByTagName('response-declaration').length;

    if (parsed?.interactions?.length > 0 && responseDecls === 0) {
        warnings.push('Interactions found but no response declarations detected.');
    }

    const schemaLocation = doc.documentElement?.getAttribute('xsi:schemaLocation');
    if (!schemaLocation) {
        warnings.push('No xsi:schemaLocation found. Schema validation may be limited.');
    }

    return {
        errors,
        warnings,
        supportedInteractions: supported,
        unsupportedInteractions: unsupported,
        stats: {
            hasAssessmentTest,
            itemCount: parsed?.assessmentTest?.items?.length ?? itemCount,
            interactionCount: parsed?.interactions?.length ?? interactionElements.length,
            responseDeclarationCount: parsed?.responseDeclarations?.length ?? responseDecls
        }
    };
};

export const explainQTI = (parsed: any | null) => {
    if (!parsed) return null;
    if (parsed.assessmentTest) {
        return {
            type: 'assessmentTest',
            title: parsed.assessmentTest.title,
            sections: parsed.assessmentTest.sections?.map((s: any) => ({
                identifier: s.identifier,
                title: s.title,
                timeLimit: s.timeLimit,
                itemCount: s.itemIds.length
            })) || [],
            totalItems: parsed.assessmentTest.items?.length || 0
        };
    }

    return {
        type: 'assessmentItem',
        title: parsed.title,
        interactionCount: parsed.interactions?.length || 0,
        interactions: (parsed.interactions || []).map((i: any) => i.type),
        responseDeclarations: (parsed.responseDeclarations || []).map((r: any) => ({
            identifier: r.identifier,
            cardinality: r.cardinality,
            baseType: r.baseType
        }))
    };
};

export const downloadTextFile = (filename: string, content: string, mime = 'text/plain') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
};
