import type { BuilderState } from '../types/builder';

export const generateQTIXML = (state: BuilderState): string => {
    const { common, interactionType, perType } = state;
    const { title, identifier, prompt } = common;

    let responseDecl = '';
    let itemBody = '';
    let responseProcessing = '';

    const escapeXML = (str: string) => {
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    };

    if (interactionType === 'choice') {
        const s = perType.choice;
        const cardinality = s.maxChoices > 1 ? 'multiple' : 'single';
        const corrects = s.options.filter(o => o.isCorrect).map(o => `<qti-value>${o.identifier}</qti-value>`).join('\n      ');

        responseDecl = `
  <qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="identifier">
    <qti-correct-response>
      ${corrects}
    </qti-correct-response>
  </qti-response-declaration>`;

        itemBody = `
    <qti-choice-interaction response-identifier="RESPONSE" shuffle="${s.shuffle}" max-choices="${s.maxChoices}" orientation="${s.orientation}">
      <qti-prompt>${escapeXML(prompt)}</qti-prompt>
      ${s.options.map(o => `<qti-simple-choice identifier="${o.identifier}">${escapeXML(o.text)}</qti-simple-choice>`).join('\n      ')}
    </qti-choice-interaction>`;

        responseProcessing = `
  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct"/>`;
    }

    else if (interactionType === 'textEntry') {
        const s = perType.textEntry;
        const baseType = s.numericOnly ? 'float' : 'string';
        const corrects = s.expectedAnswers.map(a => `<qti-value>${escapeXML(a)}</qti-value>`).join('\n      ');

        responseDecl = `
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="${baseType}">
    <qti-correct-response>
      ${corrects}
    </qti-correct-response>
  </qti-response-declaration>`;

        itemBody = `
    <p>${escapeXML(prompt)}</p>
    <qti-text-entry-interaction response-identifier="RESPONSE" expected-length="${s.expectedLength}" placeholder-text="${escapeXML(s.placeholder)}"/>`;

        responseProcessing = `
  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-correct identifier="RESPONSE"/>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>`;
    }

    else if (interactionType === 'inlineChoice') {
        const s = perType.inlineChoice;
        let template = escapeXML(s.template);
        let declarations = '';

        console.log('Generating inline choice with blanks:', Object.keys(s.blanks));

        Object.entries(s.blanks).forEach(([id, blank]) => {
            const correct = blank.options.find(o => o.isCorrect)?.identifier || '';
            declarations += `
  <qti-response-declaration identifier="${id}" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>${correct}</qti-value>
    </qti-correct-response>
  </qti-response-declaration>`;

            const optionsXml = blank.options.map(o => `<qti-inline-choice identifier="${o.identifier}">${escapeXML(o.text)}</qti-inline-choice>`).join('\n        ');
            const interaction = `<qti-inline-choice-interaction response-identifier="${id}" shuffle="false">
        ${optionsXml}
      </qti-inline-choice-interaction>`;

            console.log(`Inline choice ${id}:`, {
                options: blank.options.length,
                optionsXml: optionsXml.substring(0, 100) + '...'
            });

            template = template.replace(`[${id}]`, interaction);
        });

        console.log('Final inline choice template:', template);

        responseDecl = declarations;
        itemBody = `<p>${template}</p>`;
        responseProcessing = `
  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct"/>`;
    }

    else if (interactionType === 'hottext') {
        const s = perType.hottext;
        const cardinality = s.maxChoices > 1 ? 'multiple' : 'single';
        const corrects = s.choices.filter(c => c.isCorrect).map(c => `<qti-value>${c.identifier}</qti-value>`).join('\n      ');

        responseDecl = `
  <qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="identifier">
    <qti-correct-response>
      ${corrects}
    </qti-correct-response>
  </qti-response-declaration>`;

        // Build passage with markers for choices, then replace markers with actual tags
        let passage = s.passage;
        const markers: Record<string, string> = {};
        
        // Sort by length (longest first) to avoid partial replacements
        const sortedChoices = [...s.choices].sort((a, b) => b.text.length - a.text.length);
        
        sortedChoices.forEach((choice, idx) => {
            const marker = `__HOTTEXT_MARKER_${idx}__`;
            markers[marker] = `<qti-hottext-choice identifier="${choice.identifier}">${escapeXML(choice.text)}</qti-hottext-choice>`;
            
            // Replace choice text with marker
            const escapedText = choice.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const regex = new RegExp(`\\b${escapedText}\\b`, 'g');
            passage = passage.replace(regex, marker);
        });
        
        // Escape the passage
        passage = escapeXML(passage);
        
        // Replace markers with actual tags
        Object.entries(markers).forEach(([marker, tag]) => {
            passage = passage.replace(escapeXML(marker), tag);
        });

        itemBody = `
    <qti-hottext-interaction response-identifier="RESPONSE" max-choices="${s.maxChoices}">
      <qti-prompt>${escapeXML(prompt)}</qti-prompt>
      <p>${passage}</p>
    </qti-hottext-interaction>`;

        responseProcessing = `
  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct"/>`;
    }

    else if (interactionType === 'hotspot') {
        const s = perType.hotspot;
        const cardinality = s.maxChoices > 1 ? 'multiple' : 'single';
        const corrects = s.hotspots.filter(h => h.isCorrect).map(h => `<qti-value>${h.identifier}</qti-value>`).join('\n      ');

        responseDecl = `
  <qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="identifier">
    <qti-correct-response>
      ${corrects}
    </qti-correct-response>
  </qti-response-declaration>`;

        itemBody = `
    <qti-prompt>${escapeXML(prompt)}</qti-prompt>
    <qti-hotspot-interaction response-identifier="RESPONSE" max-choices="${s.maxChoices}">
      <qti-object type="image/png" data="${s.imageUrl}" width="${s.width}" height="${s.height}"/>
      ${s.hotspots.map(h => `<qti-hotspot-choice identifier="${h.identifier}" shape="${h.shape}" coords="${h.coords}"/>`).join('\n      ')}
    </qti-hotspot-interaction>`;

        responseProcessing = `
  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct"/>`;
    }

    else if (interactionType === 'order') {
        const s = perType.order;
        const corrects = s.correctOrder.map(id => `<qti-value>${id}</qti-value>`).join('\n      ');

        responseDecl = `
  <qti-response-declaration identifier="RESPONSE" cardinality="ordered" base-type="identifier">
    <qti-correct-response>
      ${corrects}
    </qti-correct-response>
  </qti-response-declaration>`;

        itemBody = `
    <qti-order-interaction response-identifier="RESPONSE" shuffle="false">
      <qti-prompt>${escapeXML(prompt)}</qti-prompt>
      ${s.items.map(it => `<qti-simple-choice identifier="${it.identifier}">${escapeXML(it.text)}</qti-simple-choice>`).join('\n      ')}
    </qti-order-interaction>`;

        responseProcessing = `
  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct"/>`;
    }

    else if (interactionType === 'associate') {
        const s = perType.associate;
        const corrects = s.correctPairs.map(p => {
            const [first, second] = [p.sourceId, p.targetId].sort();
            return `<qti-value>${first} ${second}</qti-value>`;
        }).join('\n      ');

        responseDecl = `
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="pair">
    <qti-correct-response>
      ${corrects}
    </qti-correct-response>
  </qti-response-declaration>`;

        itemBody = `
    <qti-associate-interaction response-identifier="RESPONSE" shuffle="false" max-associations="${s.maxAssociations}" min-associations="${s.minAssociations}">
      <qti-prompt>${escapeXML(prompt)}</qti-prompt>
      ${s.items.map(it => `<qti-simple-associable-choice identifier="${it.identifier}" match-max="1">${escapeXML(it.text)}</qti-simple-associable-choice>`).join('\n      ')}
    </qti-associate-interaction>`;

        responseProcessing = `
  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct"/>`;
    }

    else if (interactionType === 'drawing') {
        const s = perType.drawing;

        responseDecl = `
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="file">
    <qti-default-value>
      <qti-value>image/png</qti-value>
    </qti-default-value>
  </qti-response-declaration>`;

        const bgAttr = s.backgroundImage ? ` data-background="${escapeXML(s.backgroundImage)}"` : '';
        const toolsAttr = s.tools.length > 0 ? ` data-tools="${s.tools.join(',')}"` : '';

        itemBody = `
    <qti-drawing-interaction response-identifier="RESPONSE"${toolsAttr}${bgAttr}>
      <qti-prompt>${escapeXML(prompt)}</qti-prompt>
      <qti-object type="image/png" width="${s.canvasWidth}" height="${s.canvasHeight}" data="${escapeXML(s.backgroundImage || '')}"/>
    </qti-drawing-interaction>`;

        // Drawing interactions are typically manually graded
        responseProcessing = `
  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-not>
          <qti-is-null>
            <qti-variable identifier="RESPONSE"/>
          </qti-is-null>
        </qti-not>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">0</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>`;
    }

    return `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item 
  xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" 
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" 
  xsi:schemaLocation="http://www.imsglobal.org/xsd/imsqtiasi_v3p0 https://purl.imsglobal.org/spec/qti/v3p0/schema/xsd/imsqti_asiv3p0_v1p0.xsd" 
  identifier="${identifier}" 
  title="${escapeXML(title)}" 
  adaptive="false" 
  time-dependent="false">
  ${responseDecl}
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-item-body>
    ${itemBody}
  </qti-item-body>
  ${responseProcessing}
</qti-assessment-item>`.trim();
};
