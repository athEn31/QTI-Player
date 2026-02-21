/**
 * XML Diagnostics engine — VS Code-style error/warning/info analysis.
 * Produces an array of Diagnostic objects with line numbers, severity,
 * message text, source attribution, and optional quick-fix suggestions.
 */

export type DiagnosticSeverity = 'error' | 'warning' | 'info' | 'hint';

export interface QuickFix {
    label: string;
    /** The replacement text — applied to the full line */
    replaceLine: string;
}

export interface Diagnostic {
    line: number;               // 1-based
    column?: number;            // 1-based (optional)
    endColumn?: number;
    severity: DiagnosticSeverity;
    message: string;
    source: string;             // e.g. "xml", "qti", "best-practice"
    code?: string;              // short code like "xml-syntax" or "qti-missing-body"
    quickFixes?: QuickFix[];
}

// ── helpers ──────────────────────────────────────────────────────────────

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Generate quick-fix suggestions for common syntax errors */
function generateSyntaxFix(errorMsg: string, lines: string[], line: number): QuickFix[] {
    const fixes: QuickFix[] = [];
    const targetLine = lines[line - 1];
    if (!targetLine) return fixes;

    const lowerMsg = errorMsg.toLowerCase();

    // Missing closing quote
    if (lowerMsg.includes('quote') || lowerMsg.includes('unterminated string')) {
        const fixed = targetLine.endsWith('"') ? targetLine : targetLine + '"';
        fixes.push({ label: 'Add missing closing quote', replaceLine: fixed });
    }

    // Missing closing bracket / tag
    if (lowerMsg.includes('expected') && lowerMsg.includes('>')) {
        if (!targetLine.endsWith('>')) {
            fixes.push({ label: 'Add missing closing >', replaceLine: targetLine + '>' });
        }
    }

    // Unclosed parenthesis / bracket
    if (lowerMsg.includes('expected') && (lowerMsg.includes(')') || lowerMsg.includes(']'))) {
        const openParen = (targetLine.match(/\(/g) || []).length;
        const closeParen = (targetLine.match(/\)/g) || []).length;
        if (openParen > closeParen) {
            fixes.push({ label: 'Add missing closing )', replaceLine: targetLine + ')' });
        }

        const openBracket = (targetLine.match(/\[/g) || []).length;
        const closeBracket = (targetLine.match(/\]/g) || []).length;
        if (openBracket > closeBracket) {
            fixes.push({ label: 'Add missing closing ]', replaceLine: targetLine + ']' });
        }
    }

    return fixes;
}

/** Parse the DOMParser parsererror text into a Diagnostic */
function parseDOMError(xml: string): Diagnostic | null {
    // Pre-process XML to escape LaTeX ampersands (same as QTIParser)
    const sanitized = xml.replace(/(\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$)/g, (m) =>
        m.replace(/&/g, '&amp;')
    );
    const doc = new DOMParser().parseFromString(sanitized, 'text/xml');
    const errNode =
        doc.getElementsByTagName('parsererror')[0] ||
        (doc.documentElement.nodeName === 'parsererror' ? doc.documentElement : null);
    if (!errNode) return null;

    const text = errNode.textContent || '';
    const lineMatch =
        text.match(/(?:line|Line(?:\s+Number)?)\s*:?\s*(\d+)/i) ||
        text.match(/:(\d+):\d+/);
    const colMatch =
        text.match(/(?:column|Column)\s*:?\s*(\d+)/i) ||
        text.match(/:\d+:(\d+)/);

    const line = lineMatch ? parseInt(lineMatch[1]) : 1;
    const column = colMatch ? parseInt(colMatch[1]) : undefined;

    // Try to extract a cleaner message
    let message = text.replace(/^[\s\S]*?error[\s:]*?/i, '').trim();
    if (!message || message.length > 200) message = 'XML syntax error';

    const lines = xml.split('\n');
    const quickFixes = generateSyntaxFix(message, lines, line);

    return {
        line,
        column,
        severity: 'error',
        message,
        source: 'xml',
        code: 'xml-syntax',
        quickFixes: quickFixes.length > 0 ? quickFixes : undefined,
    };
}

// ── structural checks ────────────────────────────────────────────────────

function runStructuralChecks(xml: string, lines: string[]): Diagnostic[] {
    const diags: Diagnostic[] = [];

    // Strip comments and CDATA so tags inside them aren't matched.
    // Preserve newlines for accurate line-number computation.
    const stripped = xml
        .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
        .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, (m) => m.replace(/[^\n]/g, ' '));

    // Single regex matches every XML tag (open, close, and self-closing).
    // Using [^>]* (instead of [^/>]*) so that "/" inside attribute values
    // (e.g. namespace URIs) does not break the match.
    const tagRegex = /<\/?([a-zA-Z][a-zA-Z0-9:_-]*)[^>]*>/g;

    type TagEvent = { kind: 'open' | 'close'; tag: string; line: number; offset: number };
    const events: TagEvent[] = [];

    let m: RegExpExecArray | null;
    while ((m = tagRegex.exec(stripped)) !== null) {
        const fullMatch = m[0];
        const tagName = m[1];
        const line = stripped.substring(0, m.index).split('\n').length;

        if (fullMatch.startsWith('</')) {
            events.push({ kind: 'close', tag: tagName, line, offset: m.index });
        } else if (fullMatch.endsWith('/>')) {
            // Self-closing — skip
            continue;
        } else {
            events.push({ kind: 'open', tag: tagName, line, offset: m.index });
        }
    }

    const stack: { tag: string; line: number }[] = [];
    for (const ev of events) {
        if (ev.kind === 'open') {
            stack.push({ tag: ev.tag, line: ev.line });
        } else {
            if (stack.length === 0) {
                diags.push({
                    line: ev.line,
                    severity: 'error',
                    message: `Unexpected closing tag </${ev.tag}> with no matching opening tag.`,
                    source: 'xml',
                    code: 'xml-unmatched-close',
                });
            } else if (stack[stack.length - 1].tag !== ev.tag) {
                const expected = stack[stack.length - 1];
                diags.push({
                    line: ev.line,
                    severity: 'error',
                    message: `Expected closing tag </${expected.tag}> (opened on line ${expected.line}), found </${ev.tag}>.`,
                    source: 'xml',
                    code: 'xml-tag-mismatch',
                    quickFixes: [
                        {
                            label: `Fix: Replace with </${expected.tag}>`,
                            replaceLine: lines[ev.line - 1].replace(
                                new RegExp(escapeRegex(`</${ev.tag}>`)),
                                `</${expected.tag}>`
                            ),
                        },
                    ],
                });
                stack.pop();
            } else {
                stack.pop();
            }
        }
    }
    // Any remaining opens are unclosed
    for (const unclosed of stack) {
        diags.push({
            line: unclosed.line,
            severity: 'error',
            message: `Tag <${unclosed.tag}> is never closed.`,
            source: 'xml',
            code: 'xml-unclosed-tag',
            quickFixes: [
                {
                    label: `Fix: Add </${unclosed.tag}> at end`,
                    replaceLine: lines[lines.length - 1] + `</${unclosed.tag}>`,
                },
            ],
        });
    }

    return diags;
}

// ── QTI-specific checks ─────────────────────────────────────────────────

function runQTIChecks(xml: string, lines: string[]): Diagnostic[] {
    const diags: Diagnostic[] = [];
    const lowerXml = xml.toLowerCase();

    // Missing assessmentItem / qti-assessment-item root
    const hasItem =
        lowerXml.includes('<assessmentitem') ||
        lowerXml.includes('<qti-assessment-item') ||
        lowerXml.includes('<assessment-item') ||
        lowerXml.includes('<assessmenttest') ||
        lowerXml.includes('<qti-assessment-test') ||
        lowerXml.includes('<assessment-test');
    if (!hasItem) {
        diags.push({
            line: 1,
            severity: 'error',
            message: 'No <assessmentItem> or <qti-assessment-item> root element found.',
            source: 'qti',
            code: 'qti-missing-root',
            quickFixes: [
                {
                    label: 'Wrap with <assessmentItem>',
                    replaceLine: `<assessmentItem>\n${lines[0]}`,
                },
            ],
        });
    }

    // Missing itemBody
    const hasBody =
        lowerXml.includes('<itembody') || lowerXml.includes('<qti-item-body') || lowerXml.includes('<item-body');
    if (hasItem && !hasBody && !lowerXml.includes('<assessmenttest') && !lowerXml.includes('<assessment-test')) {
        // Find the assessmentItem line
        const itemLine = lines.findIndex(
            (l) => /<(assessment-?item|qti-assessment-item)/i.test(l)
        );
        const targetLine = itemLine >= 0 ? itemLine + 1 : 1;
        diags.push({
            line: targetLine,
            severity: 'error',
            message: 'Missing <itemBody> element — the item has no body content.',
            source: 'qti',
            code: 'qti-missing-body',
            quickFixes: [
                {
                    label: 'Add <itemBody> element',
                    replaceLine: lines[targetLine - 1] + '\n  <itemBody>\n    <!-- content -->\n  </itemBody>',
                },
            ],
        });
    }

    // Check for unescaped & (common mistake)
    lines.forEach((line, idx) => {
        // Skip LaTeX regions and CDATA
        if (/\\\[|\$\$|<!\[CDATA\[/.test(line)) return;
        const ampMatch = line.match(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[\da-fA-F]+;)/);
        if (ampMatch) {
            diags.push({
                line: idx + 1,
                column: ampMatch.index! + 1,
                severity: 'error',
                message: `Unescaped '&' character — use '&amp;' instead.`,
                source: 'xml',
                code: 'xml-unescaped-amp',
                quickFixes: [
                    {
                        label: 'Fix: Escape all & on this line',
                        replaceLine: line.replace(
                            /&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[\da-fA-F]+;)/g,
                            '&amp;'
                        ),
                    },
                ],
            });
        }
    });

    return diags;
}

// ── public API ───────────────────────────────────────────────────────────

/**
 * Run full diagnostics on raw XML text.
 * Returns an array of Diagnostic objects sorted by line number.
 */
export function diagnoseXML(xml: string): Diagnostic[] {
    if (!xml.trim()) return [];

    const lines = xml.split('\n');
    const diags: Diagnostic[] = [];

    // 1. DOMParser syntax error
    const domError = parseDOMError(xml);
    if (domError) diags.push(domError);

    // 2. Structural checks — always run
    diags.push(...runStructuralChecks(xml, lines));

    // 3. QTI-specific checks
    diags.push(...runQTIChecks(xml, lines));

    // De-duplicate by line+code
    const seen = new Set<string>();
    const unique = diags.filter((d) => {
        const key = `${d.line}:${d.code}:${d.message}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });

    return unique.sort((a, b) => a.line - b.line);
}
