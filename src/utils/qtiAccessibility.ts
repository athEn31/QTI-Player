export type A11ySeverity = 'error' | 'warning' | 'pass';

export interface A11yIssue {
  id: string;
  severity: A11ySeverity;
  rule: string;
  message: string;
  element?: string;
  suggestion: string;
}

export interface A11yReport {
  score: number;
  errors: number;
  warnings: number;
  passed: number;
  issues: A11yIssue[];
  parseError?: string;
}

function parseHexOrRgb(raw: string): [number, number, number] | null {
  const s = raw.trim().toLowerCase();
  const hex6 = /^#([0-9a-f]{6})$/.exec(s);
  if (hex6) {
    const n = parseInt(hex6[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const hex3 = /^#([0-9a-f]{3})$/.exec(s);
  if (hex3) {
    const [r, g, b] = hex3[1].split('').map((c) => parseInt(c + c, 16));
    return [r, g, b];
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(s);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  if (s === 'white') return [255, 255, 255];
  if (s === 'black') return [0, 0, 0];
  return null;
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(c1: [number, number, number], c2: [number, number, number]): number {
  const l1 = luminance(c1);
  const l2 = luminance(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function auditQtiAccessibility(xml: string): A11yReport {
  const trimmed = xml.trim();
  if (!trimmed) {
    return { score: 0, errors: 0, warnings: 0, passed: 0, issues: [], parseError: 'Paste QTI XML to run an accessibility audit.' };
  }

  const doc = new DOMParser().parseFromString(trimmed, 'text/xml');
  const parserErr = doc.querySelector('parsererror');
  if (parserErr) {
    return {
      score: 0,
      errors: 1,
      warnings: 0,
      passed: 0,
      issues: [],
      parseError: 'Invalid XML: ' + (parserErr.textContent?.slice(0, 160) || 'Unable to parse XML.'),
    };
  }

  const issues: A11yIssue[] = [];
  let idx = 0;
  const push = (
    severity: A11ySeverity,
    rule: string,
    message: string,
    suggestion: string,
    element?: string,
  ) => {
    issues.push({ id: `a11y-${++idx}`, severity, rule, message, suggestion, element });
  };

  const root = doc.documentElement;
  const lang = root.getAttribute('xml:lang') || root.getAttribute('lang') || '';
  if (!lang.trim()) {
    push(
      'error',
      'WCAG 3.1.1 · Language of Page',
      'Root QTI item is missing an xml:lang attribute.',
      'Add xml:lang="en-US" (or the item language) to <qti-assessment-item>.',
      `<${root.tagName}>`,
    );
  } else {
    push(
      'pass',
      'WCAG 3.1.1 · Language of Page',
      `Document language is declared (${lang}).`,
      'No action needed.',
      `<${root.tagName}>`,
    );
  }

  const title = root.getAttribute('title') || '';
  if (!title.trim()) {
    push(
      'warning',
      'WCAG 2.4.2 · Item Title',
      'Root QTI item is missing a descriptive title attribute.',
      'Add a clear title="..." attribute on the assessment item.',
      `<${root.tagName}>`,
    );
  } else {
    push(
      'pass',
      'WCAG 2.4.2 · Item Title',
      `Item title is present ("${title.slice(0, 50)}").`,
      'No action needed.',
      `<${root.tagName}>`,
    );
  }

  // Images
  const imgs = Array.from(doc.querySelectorAll('img'));
  if (imgs.length > 0) {
    let missingAlt = 0;
    let genericAlt = 0;
    for (const img of imgs) {
      const hasAlt = img.hasAttribute('alt');
      const alt = (img.getAttribute('alt') || '').trim();
      const src = (img.getAttribute('src') || '').slice(0, 60);
      if (!hasAlt) {
        missingAlt++;
        push(
          'error',
          'WCAG 1.1.1 · Non-text Content',
          `<img> is missing an alt attribute (src="${src || '...'}").`,
          'Add descriptive alt="..." text, or alt="" if the image is purely decorative.',
          '<img>',
        );
      } else if (/^(image|img|picture|photo|untitled|\d+)(\.\w+)?$/i.test(alt)) {
        genericAlt++;
        push(
          'warning',
          'WCAG 1.1.1 · Meaningful Alt Text',
          `Image alt="${alt}" looks like a placeholder filename.`,
          'Replace with a meaningful description of what the learner needs to know.',
          '<img>',
        );
      }
    }
    if (missingAlt === 0 && genericAlt === 0) {
      push(
        'pass',
        'WCAG 1.1.1 · Non-text Content',
        `All ${imgs.length} image(s) include an alt attribute.`,
        'Verify that decorative images use alt="" and informative images describe key details.',
      );
    }
  }

  // Audio & interactive triggers
  const audioTriggers = Array.from(
    doc.querySelectorAll('[data-qti-audio], [data-audio], .audio-trigger, audio, video'),
  );
  for (const el of audioTriggers) {
    const tag = el.tagName.toLowerCase();
    const label =
      el.getAttribute('aria-label') ||
      el.getAttribute('aria-labelledby') ||
      el.getAttribute('title') ||
      (el.textContent || '').trim();
    if (!label) {
      push(
        'error',
        'WCAG 4.1.2 · Name, Role, Value',
        `<${tag}> audio/media element has no accessible label.`,
        'Add aria-label="Play audio..." so screen readers announce its purpose.',
        `<${tag}>`,
      );
    }
    if (tag !== 'audio' && tag !== 'video' && tag !== 'button') {
      const role = el.getAttribute('role');
      const tab = el.getAttribute('tabindex');
      if (role !== 'button' || tab === null) {
        push(
          'warning',
          'WCAG 2.1.1 · Keyboard Accessible',
          `Interactive <${tag}> trigger may not be keyboard-focusable.`,
          'Use a <button> or add role="button" and tabindex="0".',
          `<${tag}>`,
        );
      }
    }
    if (tag === 'video' && !el.querySelector('track')) {
      push(
        'warning',
        'WCAG 1.2.2 · Captions (Prerecorded)',
        '<video> has no <track kind="captions"> element.',
        'Add a WebVTT captions track for deaf or hard-of-hearing learners.',
        '<video>',
      );
    }
  }

  // Tables
  const tables = Array.from(doc.querySelectorAll('table'));
  for (const table of tables) {
    const ths = Array.from(table.querySelectorAll('th'));
    if (ths.length === 0) {
      push(
        'error',
        'WCAG 1.3.1 · Table Headers',
        '<table> has no <th> header cells.',
        'Use <th scope="col"> or <th scope="row"> for header cells.',
        '<table>',
      );
    } else if (ths.some((th) => !th.hasAttribute('scope'))) {
      push(
        'warning',
        'WCAG 1.3.1 · Table Scope',
        'Some <th> cells are missing scope="col" or scope="row".',
        'Add scope attributes to all <th> cells.',
        '<th>',
      );
    } else {
      push(
        'pass',
        'WCAG 1.3.1 · Table Structure',
        'Table headers use proper <th> and scope attributes.',
        'No action needed.',
        '<table>',
      );
    }
  }

  // Headings
  const headings = Array.from(doc.querySelectorAll('h1, h2, h3, h4, h5, h6')).map((h) =>
    Number(h.tagName[1]),
  );
  if (headings.length > 1) {
    let skipped = false;
    for (let i = 1; i < headings.length; i++) {
      if (headings[i] - headings[i - 1] > 1) {
        skipped = true;
        push(
          'warning',
          'WCAG 1.3.1 · Heading Hierarchy',
          `Heading level jumps from <h${headings[i - 1]}> to <h${headings[i]}>.`,
          'Avoid skipping heading levels so screen-reader navigation stays logical.',
          `<h${headings[i]}>`,
        );
        break;
      }
    }
    if (!skipped) {
      push(
        'pass',
        'WCAG 1.3.1 · Heading Hierarchy',
        'Heading levels follow a sequential order.',
        'No action needed.',
      );
    }
  }

  // MathML
  const maths = Array.from(doc.querySelectorAll('math'));
  if (maths.length > 0) {
    const missingSpeech = maths.filter(
      (m) => !m.hasAttribute('alttext') && !m.hasAttribute('aria-label'),
    );
    if (missingSpeech.length > 0) {
      push(
        'warning',
        'WCAG 1.1.1 · MathML Spoken Text',
        `${missingSpeech.length} <math> expression(s) lack alttext or aria-label.`,
        'Add alttext="..." with plain-English spoken math for screen readers.',
        '<math>',
      );
    } else {
      push(
        'pass',
        'WCAG 1.1.1 · MathML Spoken Text',
        `All ${maths.length} <math> expression(s) include spoken alttext/aria-label.`,
        'No action needed.',
      );
    }
  }

  // Inline color contrast
  const styled = Array.from(doc.querySelectorAll('[style]'));
  for (const el of styled) {
    const style = el.getAttribute('style') || '';
    const fgMatch = /(?:^|;)\s*color\s*:\s*([^;!]+)/i.exec(style);
    const bgMatch = /(?:^|;)\s*background(?:-color)?\s*:\s*([^;!]+)/i.exec(style);
    if (fgMatch && bgMatch) {
      const fg = parseHexOrRgb(fgMatch[1]);
      const bg = parseHexOrRgb(bgMatch[1]);
      if (fg && bg) {
        const ratio = contrastRatio(fg, bg);
        if (ratio < 4.5) {
          push(
            'error',
            'WCAG 1.4.3 · Contrast (Minimum)',
            `Low inline contrast ratio (${ratio.toFixed(2)}:1) between ${fgMatch[1].trim()} and ${bgMatch[1].trim()}.`,
            'Increase text/background contrast to at least 4.5:1 (3:1 for large text).',
            `<${el.tagName.toLowerCase()}>`,
          );
        }
      }
    }
  }

  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const passed = issues.filter((i) => i.severity === 'pass').length;
  const totalChecks = Math.max(1, errors + warnings + passed);
  const weighted = passed + warnings * 0.5;
  const score = Math.round((weighted / totalChecks) * 100);

  return { score, errors, warnings, passed, issues };
}

export function applySafeA11yFixes(xml: string): { fixedXml: string; changes: string[] } {
  const doc = new DOMParser().parseFromString(xml.trim(), 'text/xml');
  if (doc.querySelector('parsererror')) return { fixedXml: xml, changes: [] };

  const changes: string[] = [];
  const root = doc.documentElement;
  if (!root.getAttribute('xml:lang') && !root.getAttribute('lang')) {
    root.setAttribute('xml:lang', 'en-US');
    changes.push('Added xml:lang="en-US" to root item');
  }
  if (!root.getAttribute('title')) {
    root.setAttribute('title', root.getAttribute('identifier') || 'QTI Assessment Item');
    changes.push('Added title attribute to root item');
  }

  let fixedAlts = 0;
  for (const img of Array.from(doc.querySelectorAll('img'))) {
    if (!img.hasAttribute('alt')) {
      img.setAttribute('alt', '');
      fixedAlts++;
    }
  }
  if (fixedAlts) changes.push(`Added alt="" to ${fixedAlts} image(s) missing alt`);

  let fixedTh = 0;
  for (const th of Array.from(doc.querySelectorAll('table th'))) {
    if (!th.hasAttribute('scope')) {
      th.setAttribute('scope', 'col');
      fixedTh++;
    }
  }
  if (fixedTh) changes.push(`Added scope="col" to ${fixedTh} table header(s)`);

  let fixedAudio = 0;
  for (const el of Array.from(doc.querySelectorAll('[data-qti-audio], [data-audio], .audio-trigger'))) {
    if (!el.getAttribute('aria-label') && !(el.textContent || '').trim()) {
      el.setAttribute('aria-label', 'Play audio');
      fixedAudio++;
    }
    if (el.tagName.toLowerCase() !== 'button') {
      if (!el.getAttribute('role')) el.setAttribute('role', 'button');
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
    }
  }
  if (fixedAudio) changes.push(`Added keyboard/ARIA labels to ${fixedAudio} audio trigger(s)`);

  const serialized = new XMLSerializer().serializeToString(doc);
  return { fixedXml: serialized, changes };
}
