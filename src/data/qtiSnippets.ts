export const SNIPPET_CATEGORIES = ['Choice & text', 'Matching & ordering', 'Graphics', 'Media & files', 'Scoring & layouts'] as const;
export type SnippetCategory = typeof SNIPPET_CATEGORIES[number];

export interface QTISnippet {
  id: string;
  title: string;
  description: string;
  category: SnippetCategory;
  tags: string[];
  notes: string[];
  scoring: string;
  preview: boolean;
  assets?: { path: string; url: string }[];
  xml: string;
}

const MATCH = '<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct"/>';
const MAP = '<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response"/>';
const POINT = '<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response_point"/>';
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function response(cardinality: string, baseType: string, answers: string[] = [], extra = '', id = 'RESPONSE') {
  return `<qti-response-declaration identifier="${id}" cardinality="${cardinality}" base-type="${baseType}">
${answers.length ? `  <qti-correct-response>${answers.map(answer => `<qti-value>${escape(answer)}</qti-value>`).join('')}</qti-correct-response>\n` : ''}${extra}
</qti-response-declaration>`;
}

interface SnippetInput extends Omit<QTISnippet, 'xml' | 'notes' | 'scoring' | 'preview'> {
  body: string;
  declaration: string;
  processing?: string;
  outcomes?: string;
  feedback?: string;
  notes?: string[];
  scoring?: string;
  preview?: boolean;
}

function snippet(input: SnippetInput): QTISnippet {
  const { body, declaration, processing = MATCH, outcomes = '', feedback = '', ...meta } = input;
  const indent = (xml: string) => xml.split('\n').map(line => `  ${line}`).join('\n');
  return {
    ...meta,
    notes: input.notes ?? ['Change the prompt and choices, then update the correct response to match.'],
    scoring: input.scoring ?? 'Exact match · 1 point',
    preview: input.preview ?? true,
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsglobal.org/xsd/imsqtiasi_v3p0 https://purl.imsglobal.org/spec/qti/v3p0/schema/xsd/imsqti_asiv3p0_v1p0.xsd"
  identifier="${input.id}" title="${escape(input.title)}"
  adaptive="false" time-dependent="false" xml:lang="en">
${indent(declaration)}
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
${outcomes ? `${indent(outcomes)}\n` : ''}  <qti-item-body>
${indent(indent(body))}
  </qti-item-body>
${processing ? `${indent(processing)}\n` : ''}${feedback ? `${indent(feedback)}\n` : ''}</qti-assessment-item>`,
  };
}

const choiceBody = `<qti-choice-interaction response-identifier="RESPONSE" shuffle="false" max-choices="1">
  <qti-prompt>Which polygon has three sides?</qti-prompt>
  <qti-simple-choice identifier="TRIANGLE">Triangle</qti-simple-choice>
  <qti-simple-choice identifier="SQUARE">Square</qti-simple-choice>
  <qti-simple-choice identifier="PENTAGON">Pentagon</qti-simple-choice>
</qti-choice-interaction>`;
const multiBody = `<qti-choice-interaction response-identifier="RESPONSE" shuffle="false" max-choices="0">
  <qti-prompt>Select all the even numbers.</qti-prompt>
  <qti-simple-choice identifier="TWO">2</qti-simple-choice>
  <qti-simple-choice identifier="THREE">3</qti-simple-choice>
  <qti-simple-choice identifier="FOUR">4</qti-simple-choice>
</qti-choice-interaction>`;
const graphicAsset = [{ path: 'assets/shapes.svg', url: '/snippets/shapes.svg' }];
const image = '<img src="assets/shapes.svg" width="480" height="200" alt="A triangle on the left, a square in the middle, and a circle on the right."/>';
const hotspots = `  <qti-hotspot-choice identifier="TRIANGLE" shape="poly" coords="80,30,30,150,130,150" hotspot-label="Triangle"/>
  <qti-hotspot-choice identifier="SQUARE" shape="rect" coords="190,50,290,150" hotspot-label="Square"/>
  <qti-hotspot-choice identifier="CIRCLE" shape="circle" coords="400,100,50" hotspot-label="Circle"/>`;
const graphicNotes = ['Download shapes.svg and place it in an assets folder beside the XML. Keep its 480 × 200 coordinate space when editing hotspots.', 'This interaction needs a compatible QTI delivery engine; the current Renderer does not implement it.'];
const manualNotes = ['No automatic score is assigned. Configure human marking or an external scoring service in your delivery platform.'];
const pointMapping = `<qti-area-mapping default-value="0" lower-bound="0" upper-bound="1">
  <qti-area-map-entry shape="rect" coords="190,50,290,150" mapped-value="1"/>
</qti-area-mapping>`;

export const QTI_SNIPPETS: QTISnippet[] = [
  snippet({
    id: 'single-choice', title: 'Single choice', category: 'Choice & text',
    description: 'One correct answer from a set of options.', tags: ['choice', 'radio', 'identifier'],
    declaration: response('single', 'identifier', ['TRIANGLE']), body: choiceBody,
  }),
  snippet({
    id: 'multiple-response', title: 'Multiple response', category: 'Choice & text',
    description: 'Select all correct options for an all-or-nothing score.', tags: ['choice', 'checkbox', 'multiple'],
    declaration: response('multiple', 'identifier', ['TWO', 'FOUR']), body: multiBody,
    notes: ['max-choices="0" allows any number of selections. Both even numbers and no distractors must be selected for 1 point.'],
  }),
  snippet({
    id: 'text-entry', title: 'Short text entry', category: 'Choice & text',
    description: 'An inline blank with a case-sensitive text answer.', tags: ['string', 'fill in the blank', 'text-entry'],
    declaration: response('single', 'string', ['blue']),
    body: '<p>Complete the sentence in lowercase: A clear daytime sky is <qti-text-entry-interaction response-identifier="RESPONSE" expected-length="8"/>.</p>',
    notes: ['The expected answer is blue. Exact string matching is case-sensitive; change processing if you need alternative spellings or case-insensitive marking.'],
  }),
  snippet({
    id: 'numeric-entry', title: 'Numeric entry', category: 'Choice & text',
    description: 'Capture a whole number using an integer response.', tags: ['integer', 'number', 'text-entry'],
    declaration: response('single', 'integer', ['42']),
    body: '<p>What is 6 × 7? <qti-text-entry-interaction response-identifier="RESPONSE" expected-length="3"/></p>',
    notes: ['The expected integer is 42. For decimal answers, use float and an appropriate numeric comparison rule.'],
  }),
  snippet({
    id: 'inline-choice', title: 'Inline choice', category: 'Choice & text',
    description: 'Place a dropdown within a sentence.', tags: ['dropdown', 'inline', 'identifier'],
    declaration: response('single', 'identifier', ['THREE']),
    body: `<p>A triangle has <qti-inline-choice-interaction response-identifier="RESPONSE" shuffle="false">
  <qti-inline-choice identifier="TWO">two</qti-inline-choice>
  <qti-inline-choice identifier="THREE">three</qti-inline-choice>
  <qti-inline-choice identifier="FOUR">four</qti-inline-choice>
</qti-inline-choice-interaction> sides.</p>`,
  }),
  snippet({
    id: 'extended-text', title: 'Extended text', category: 'Choice & text',
    description: 'A written response with a candidate rubric and human marking.', tags: ['essay', 'string', 'rubric'],
    declaration: response('single', 'string'), processing: '', scoring: 'Human marked', notes: manualNotes,
    body: `<qti-rubric-block view="candidate"><p>Write two or three sentences. Include a reason and an example.</p></qti-rubric-block>
<qti-extended-text-interaction response-identifier="RESPONSE" expected-lines="6" expected-length="400">
  <qti-prompt>Explain how planting trees can benefit a neighbourhood.</qti-prompt>
</qti-extended-text-interaction>`,
  }),
  snippet({
    id: 'hottext', title: 'Hottext selection', category: 'Choice & text',
    description: 'Select a word inside a passage.', tags: ['hottext', 'passage', 'identifier'],
    declaration: response('single', 'identifier', ['VERB']),
    body: `<qti-hottext-interaction response-identifier="RESPONSE" max-choices="1">
  <qti-prompt>Select the verb in the sentence.</qti-prompt>
  <p>The <qti-hottext identifier="NOUN">bird</qti-hottext> <qti-hottext identifier="VERB">sings</qti-hottext> <qti-hottext identifier="ADVERB">softly</qti-hottext>.</p>
</qti-hottext-interaction>`,
  }),
  snippet({
    id: 'slider', title: 'Numeric slider', category: 'Choice & text',
    description: 'Choose an integer within a fixed range.', tags: ['slider', 'integer', 'range'],
    declaration: response('single', 'integer', ['50']),
    body: `<qti-slider-interaction response-identifier="RESPONSE" lower-bound="0" upper-bound="100" step="10" orientation="horizontal">
  <qti-prompt>Move the slider to half of 100.</qti-prompt>
</qti-slider-interaction>`,
    notes: ['The correct value is 50. Keep the correct answer within the bounds and reachable using the selected step.'],
  }),
  snippet({
    id: 'match', title: 'Match two sets', category: 'Matching & ordering',
    description: 'Pair each shape with its number of sides.', tags: ['match', 'directedPair', 'two sets'],
    declaration: response('multiple', 'directedPair', ['TRIANGLE THREE', 'SQUARE FOUR']),
    body: `<qti-match-interaction response-identifier="RESPONSE" shuffle="false" max-associations="2">
  <qti-prompt>Match each shape to its number of sides.</qti-prompt>
  <qti-simple-match-set>
    <qti-simple-associable-choice identifier="TRIANGLE" match-max="1">Triangle</qti-simple-associable-choice>
    <qti-simple-associable-choice identifier="SQUARE" match-max="1">Square</qti-simple-associable-choice>
  </qti-simple-match-set>
  <qti-simple-match-set>
    <qti-simple-associable-choice identifier="THREE" match-max="1">3</qti-simple-associable-choice>
    <qti-simple-associable-choice identifier="FOUR" match-max="1">4</qti-simple-associable-choice>
  </qti-simple-match-set>
</qti-match-interaction>`,
    notes: ['Each directedPair records the source identifier followed by the target identifier. Both pairs must match for 1 point.'],
  }),
  snippet({
    id: 'gap-match', title: 'Gap match', category: 'Matching & ordering',
    description: 'Fill passage gaps from a shared word bank.', tags: ['gap', 'drag and drop', 'directedPair'],
    declaration: response('multiple', 'directedPair', ['COLD GAP1', 'HOT GAP2']),
    body: `<qti-gap-match-interaction response-identifier="RESPONSE" shuffle="false">
  <qti-prompt>Use each word once to complete the sentences.</qti-prompt>
  <qti-gap-text identifier="HOT" match-max="1">hot</qti-gap-text>
  <qti-gap-text identifier="COLD" match-max="1">cold</qti-gap-text>
  <p>Ice feels <qti-gap identifier="GAP1"/>. Boiling water feels <qti-gap identifier="GAP2"/>.</p>
</qti-gap-match-interaction>`,
    notes: ['The source of each directedPair is a word-bank identifier; the target is a gap identifier. match-max limits reuse of a word.'],
  }),
  snippet({
    id: 'order', title: 'Order a sequence', category: 'Matching & ordering',
    description: 'Arrange shuffled choices into a specified sequence.', tags: ['order', 'ordered', 'sequence'],
    declaration: response('ordered', 'identifier', ['FIRST', 'SECOND', 'THIRD']),
    body: `<qti-order-interaction response-identifier="RESPONSE" shuffle="true" orientation="vertical">
  <qti-prompt>Arrange these numbers from smallest to largest.</qti-prompt>
  <qti-simple-choice identifier="THIRD">30</qti-simple-choice>
  <qti-simple-choice identifier="FIRST">10</qti-simple-choice>
  <qti-simple-choice identifier="SECOND">20</qti-simple-choice>
</qti-order-interaction>`,
    notes: ['The order of qti-value elements in qti-correct-response defines the answer sequence.'],
  }),
  snippet({
    id: 'associate', title: 'Associate within a set', category: 'Matching & ordering',
    description: 'Create unordered pairs from a single set of choices.', tags: ['associate', 'pair'], preview: false,
    declaration: response('multiple', 'pair', ['CAT KITTEN', 'DOG PUPPY']),
    body: `<qti-associate-interaction response-identifier="RESPONSE" shuffle="false" max-associations="2">
  <qti-prompt>Pair each animal with its young.</qti-prompt>
  <qti-simple-associable-choice identifier="CAT" match-max="1">Cat</qti-simple-associable-choice>
  <qti-simple-associable-choice identifier="DOG" match-max="1">Dog</qti-simple-associable-choice>
  <qti-simple-associable-choice identifier="KITTEN" match-max="1">Kitten</qti-simple-associable-choice>
  <qti-simple-associable-choice identifier="PUPPY" match-max="1">Puppy</qti-simple-associable-choice>
</qti-associate-interaction>`,
    notes: ['pair values are unordered, unlike directedPair values. The current Renderer does not implement associate interactions.'],
  }),
  snippet({
    id: 'hotspot', title: 'Hotspot selection', category: 'Graphics',
    description: 'Select a predefined region of an image.', tags: ['hotspot', 'coordinates', 'identifier'],
    preview: false, assets: graphicAsset, notes: graphicNotes,
    declaration: response('single', 'identifier', ['SQUARE']),
    body: `<qti-hotspot-interaction response-identifier="RESPONSE" max-choices="1">
  <qti-prompt>Select the square.</qti-prompt>
  ${image}
${hotspots}
</qti-hotspot-interaction>`,
  }),
  snippet({
    id: 'select-point', title: 'Select a point', category: 'Graphics',
    description: 'Score a selected coordinate using an invisible target region.', tags: ['point', 'area mapping', 'coordinates'],
    preview: false, assets: graphicAsset, notes: graphicNotes, scoring: 'Area mapping · 0–1 point',
    declaration: response('single', 'point', ['240 100'], pointMapping), processing: POINT,
    body: `<qti-select-point-interaction response-identifier="RESPONSE" max-choices="1">
  <qti-prompt>Select a point inside the square.</qti-prompt>
  ${image}
</qti-select-point-interaction>`,
  }),
  snippet({
    id: 'graphic-order', title: 'Graphic order', category: 'Graphics',
    description: 'Order selectable regions of an image.', tags: ['hotspot', 'ordered', 'graphic-order'],
    preview: false, assets: graphicAsset, notes: graphicNotes,
    declaration: response('ordered', 'identifier', ['TRIANGLE', 'SQUARE', 'CIRCLE']),
    body: `<qti-graphic-order-interaction response-identifier="RESPONSE">
  <qti-prompt>Select the shapes from left to right.</qti-prompt>
  ${image}
${hotspots}
</qti-graphic-order-interaction>`,
  }),
  snippet({
    id: 'graphic-associate', title: 'Graphic associate', category: 'Graphics',
    description: 'Connect two regions of the same image.', tags: ['pair', 'hotspot', 'graphic-associate'],
    preview: false, assets: graphicAsset, notes: graphicNotes,
    declaration: response('multiple', 'pair', ['SQUARE TRIANGLE']),
    body: `<qti-graphic-associate-interaction response-identifier="RESPONSE" max-associations="1">
  <qti-prompt>Connect the two shapes with straight sides.</qti-prompt>
  ${image}
  <qti-associable-hotspot identifier="TRIANGLE" match-max="1" shape="poly" coords="80,30,30,150,130,150"/>
  <qti-associable-hotspot identifier="SQUARE" match-max="1" shape="rect" coords="190,50,290,150"/>
  <qti-associable-hotspot identifier="CIRCLE" match-max="1" shape="circle" coords="400,100,50"/>
</qti-graphic-associate-interaction>`,
  }),
  snippet({
    id: 'graphic-gap-match', title: 'Graphic gap match', category: 'Graphics',
    description: 'Place labels onto target regions in a diagram.', tags: ['directedPair', 'labels', 'graphic-gap-match'],
    preview: false, assets: graphicAsset, notes: graphicNotes,
    declaration: response('multiple', 'directedPair', ['THREE TRIANGLE', 'FOUR SQUARE']),
    body: `<qti-graphic-gap-match-interaction response-identifier="RESPONSE" max-associations="2">
  <qti-prompt>Label each polygon with its number of sides.</qti-prompt>
  ${image}
  <qti-gap-text identifier="THREE" match-max="1">3 sides</qti-gap-text>
  <qti-gap-text identifier="FOUR" match-max="1">4 sides</qti-gap-text>
  <qti-associable-hotspot identifier="TRIANGLE" match-max="1" shape="rect" coords="40,110,120,145"/>
  <qti-associable-hotspot identifier="SQUARE" match-max="1" shape="rect" coords="200,110,280,145"/>
</qti-graphic-gap-match-interaction>`,
  }),
  snippet({
    id: 'position-object', title: 'Position an object', category: 'Graphics',
    description: 'Place a marker on an image and score its position.', tags: ['point', 'stage', 'position-object'],
    preview: false, assets: [...graphicAsset, { path: 'assets/marker.svg', url: '/snippets/marker.svg' }],
    notes: [...graphicNotes, 'Also place marker.svg in the assets folder. The response records the marker centre in stage coordinates.'],
    scoring: 'Area mapping · 0–1 point', declaration: response('single', 'point', ['240 100'], pointMapping), processing: POINT,
    body: `<p>Place the marker inside the square.</p>
<qti-position-object-stage>
  ${image}
  <qti-position-object-interaction response-identifier="RESPONSE" max-choices="1">
    <img src="assets/marker.svg" alt="Position marker" width="24" height="24"/>
  </qti-position-object-interaction>
</qti-position-object-stage>`,
  }),
  snippet({
    id: 'drawing', title: 'Drawing response', category: 'Media & files',
    description: 'Collect a drawing on a supplied canvas image.', tags: ['drawing', 'file', 'canvas'],
    preview: false, assets: graphicAsset, notes: [...graphicNotes, ...manualNotes], scoring: 'Human marked',
    declaration: response('single', 'file'), processing: '',
    body: `<qti-drawing-interaction response-identifier="RESPONSE">
  <qti-prompt>Draw a line through the centre of each shape.</qti-prompt>
  ${image}
</qti-drawing-interaction>`,
  }),
  snippet({
    id: 'upload', title: 'File upload', category: 'Media & files',
    description: 'Collect a prepared document as a file response.', tags: ['upload', 'file', 'human marked'],
    preview: false, notes: [...manualNotes, 'File storage, permitted formats, size limits, and upload controls are provided by the delivery platform. The current Renderer does not implement file uploads.'],
    declaration: response('single', 'file'), processing: '', scoring: 'Human marked',
    body: `<qti-upload-interaction response-identifier="RESPONSE">
  <qti-prompt>Upload a PDF containing your worked solution and a short explanation of your method.</qti-prompt>
</qti-upload-interaction>`,
  }),
  snippet({
    id: 'media', title: 'Media play count', category: 'Media & files',
    description: 'Track how many times a candidate plays a supplied recording.', tags: ['media', 'audio', 'integer'],
    preview: false, scoring: 'Unscored · play count', declaration: response('single', 'integer'), processing: '',
    notes: ['Supply your own assets/instructions.mp3 recording and update the transcript to match it. No audio is bundled with this template.', 'autostart="false" lets candidates initiate playback. The response is a play count, not a comprehension score.'],
    body: `<qti-media-interaction response-identifier="RESPONSE" autostart="false" min-plays="1" max-plays="2" loop="false">
  <qti-prompt>Listen to the instructions. You may play the recording twice.</qti-prompt>
  <audio controls="controls"><source src="assets/instructions.mp3" type="audio/mpeg"/></audio>
</qti-media-interaction>
<p>Transcript: [Replace this text with an equivalent transcript of your recording.]</p>`,
  }),
  snippet({
    id: 'partial-credit', title: 'Partial credit mapping', category: 'Scoring & layouts',
    description: 'Award points for correct choices and subtract for a distractor.', tags: ['mapping', 'map_response', 'multiple'],
    declaration: response('multiple', 'identifier', ['TWO', 'FOUR'], `<qti-mapping default-value="-1" lower-bound="0" upper-bound="2">
  <qti-map-entry map-key="TWO" mapped-value="1"/>
  <qti-map-entry map-key="FOUR" mapped-value="1"/>
</qti-mapping>`), body: multiBody, processing: MAP, scoring: 'Partial credit · 0–2 points',
    notes: ['Each even number earns 1 point; selecting 3 subtracts 1 point. The final score is clamped between 0 and 2.'],
  }),
  snippet({
    id: 'modal-feedback', title: 'Correct / incorrect feedback', category: 'Scoring & layouts',
    description: 'Set a feedback outcome and show an explanation after scoring.', tags: ['feedback', 'outcome', 'response-condition'],
    declaration: response('single', 'identifier', ['TRIANGLE']), body: choiceBody,
    outcomes: '<qti-outcome-declaration identifier="FEEDBACK" cardinality="single" base-type="identifier"/>',
    processing: `<qti-response-processing>
  <qti-response-condition>
    <qti-response-if>
      <qti-match><qti-variable identifier="RESPONSE"/><qti-correct identifier="RESPONSE"/></qti-match>
      <qti-set-outcome-value identifier="SCORE"><qti-base-value base-type="float">1</qti-base-value></qti-set-outcome-value>
      <qti-set-outcome-value identifier="FEEDBACK"><qti-base-value base-type="identifier">CORRECT</qti-base-value></qti-set-outcome-value>
    </qti-response-if>
    <qti-response-else>
      <qti-set-outcome-value identifier="SCORE"><qti-base-value base-type="float">0</qti-base-value></qti-set-outcome-value>
      <qti-set-outcome-value identifier="FEEDBACK"><qti-base-value base-type="identifier">INCORRECT</qti-base-value></qti-set-outcome-value>
    </qti-response-else>
  </qti-response-condition>
</qti-response-processing>`,
    feedback: `<qti-modal-feedback outcome-identifier="FEEDBACK" identifier="CORRECT" show-hide="show">
  <qti-content-body><p>Correct. A triangle has three straight sides.</p></qti-content-body>
</qti-modal-feedback>
<qti-modal-feedback outcome-identifier="FEEDBACK" identifier="INCORRECT" show-hide="show">
  <qti-content-body><p>A triangle has three sides. A square has four and a pentagon has five.</p></qti-content-body>
</qti-modal-feedback>`,
    notes: ['The FEEDBACK outcome selects which modal feedback is shown. Both branches set SCORE and FEEDBACK explicitly on every attempt.'],
  }),
  snippet({
    id: 'reading-layout', title: 'Reading passage with a question', category: 'Scoring & layouts',
    description: 'Keep an accessible passage and its question in a single item.', tags: ['passage', 'layout', 'accessible prompt'],
    declaration: response('single', 'identifier', ['SHELTER']),
    body: `<div>
  <h2>The garden visitor</h2>
  <p>Meera placed a shallow bowl of water under a tree. A bird landed beside it, drank, and rested in the shade.</p>
</div>
<qti-choice-interaction response-identifier="RESPONSE" max-choices="1" shuffle="false">
  <qti-prompt>Why did the bird rest under the tree?</qti-prompt>
  <qti-simple-choice identifier="SHELTER">The tree provided shade.</qti-simple-choice>
  <qti-simple-choice identifier="FOOD">Meera left food there.</qti-simple-choice>
  <qti-simple-choice identifier="NEST">The passage describes its nest.</qti-simple-choice>
</qti-choice-interaction>`,
    notes: ['Use descriptive headings and an explicit question prompt. This is a self-contained passage; shared stimuli need separate resources and package references.'],
  }),
  snippet({
    id: 'mathml', title: 'MathML in a numeric question', category: 'Scoring & layouts',
    description: 'Combine structured mathematics with an inline numeric response.', tags: ['MathML', 'math', 'integer', 'accessible'],
    declaration: response('single', 'integer', ['9']),
    body: `<p>Calculate <math xmlns="http://www.w3.org/1998/Math/MathML" aria-label="three squared"><msup><mn>3</mn><mn>2</mn></msup></math>.
  <qti-text-entry-interaction response-identifier="RESPONSE" expected-length="3"/>
</p>`,
    notes: ['MathML uses its own namespace. Preserve that namespace when copying the expression. The correct integer is 9.'],
  }),
  snippet({
    id: 'end-attempt', title: 'End attempt button', category: 'Scoring & layouts',
    description: 'Expose an explicit action that ends the current item attempt.', tags: ['end-attempt', 'boolean', 'submit'],
    preview: false, declaration: `${response('single', 'identifier', ['TRIANGLE'])}\n${response('single', 'boolean', [], '', 'FINISH')}`,
    body: `${choiceBody}
<p><qti-end-attempt-interaction response-identifier="FINISH" title="Finish this item" count-attempt="true"/></p>`,
    notes: ['The FINISH response becomes true when the button is activated. Attempt lifecycle and navigation are controlled by the delivery engine; the current Renderer does not implement this interaction.'],
  }),
];

export function getSnippetRendererUrl(xml: string): string {
  const bytes = new TextEncoder().encode(xml);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `/render#qti=${encodeURIComponent(btoa(binary))}`;
}

export function filterSnippets(query: string, category: string, previewOnly: boolean): QTISnippet[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return QTI_SNIPPETS.filter(item =>
    (category === 'All' || item.category === category) &&
    (!previewOnly || item.preview) &&
    words.every(word => [item.title, item.description, item.category, ...item.tags, item.xml].join(' ').toLowerCase().includes(word)),
  );
}
