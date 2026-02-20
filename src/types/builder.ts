export type InteractionType = 'choice' | 'textEntry' | 'inlineChoice' | 'hottext' | 'hotspot' | 'order' | 'associate' | 'drawing';

export interface CommonState {
    title: string;
    identifier: string;
    prompt: string;
}

export interface ChoiceOption {
    identifier: string;
    text: string;
    isCorrect: boolean;
}

export interface ChoiceState {
    shuffle: boolean;
    maxChoices: number;
    orientation: 'vertical' | 'horizontal';
    options: ChoiceOption[];
    correctFeedback?: string;
    incorrectFeedback?: string;
}

export interface TextEntryState {
    expectedAnswers: string[];
    caseSensitive: boolean;
    numericOnly: boolean;
    tolerance: number;
    placeholder: string;
    expectedLength: number;
}

export interface InlineChoiceOption {
    identifier: string;
    text: string;
    isCorrect: boolean;
}

export interface InlineChoiceBlank {
    id: string;
    options: InlineChoiceOption[];
}

export interface InlineChoiceState {
    template: string; // e.g. "The capital of France is [blank_1]."
    blanks: Record<string, InlineChoiceBlank>;
}

export interface Hotspot {
    identifier: string;
    shape: 'rect' | 'circle' | 'poly';
    coords: string;
    isCorrect: boolean;
}

export interface HottextChoice {
    identifier: string;
    text: string;
    isCorrect: boolean;
}

export interface HottextState {
    passage: string;
    maxChoices: number;
    choices: HottextChoice[];
}

export interface HotspotState {
    imageUrl: string;
    width: number;
    height: number;
    maxChoices: number;
    hotspots: Hotspot[];
}

export interface OrderItem {
    identifier: string;
    text: string;
}

export interface OrderState {
    items: OrderItem[];
    correctOrder: string[]; // array of identifiers in correct order
}

export interface AssociateItem {
    identifier: string;
    text: string;
}

export interface AssociatePair {
    sourceId: string;
    targetId: string;
}

export interface AssociateState {
    items: AssociateItem[];
    correctPairs: AssociatePair[];
    maxAssociations: number;
    minAssociations: number;
}

export interface DrawingState {
    canvasWidth: number;
    canvasHeight: number;
    backgroundImage: string;
    strokeColor: string;
    strokeWidth: number;
    tools: ('pen' | 'line' | 'rectangle' | 'ellipse' | 'eraser')[];
    expectedDescription: string;
}

export interface BuilderState {
    common: CommonState;
    interactionType: InteractionType;
    perType: {
        choice: ChoiceState;
        textEntry: TextEntryState;
        inlineChoice: InlineChoiceState;
        hottext: HottextState;
        hotspot: HotspotState;
        order: OrderState;
        associate: AssociateState;
        drawing: DrawingState;
    };
}
