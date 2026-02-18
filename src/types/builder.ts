export type InteractionType = 'choice' | 'textEntry' | 'inlineChoice' | 'hotspot' | 'order';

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

export interface BuilderState {
    common: CommonState;
    interactionType: InteractionType;
    perType: {
        choice: ChoiceState;
        textEntry: TextEntryState;
        inlineChoice: InlineChoiceState;
        hotspot: HotspotState;
        order: OrderState;
    };
}
