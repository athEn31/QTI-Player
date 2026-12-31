import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import { applySafeA11yFixes, auditQtiAccessibility, type A11ySeverity } from '../utils/qtiAccessibility';
import { FeedbackModal } from '../components/FeedbackModal';
import { shouldTriggerFeedback } from '../utils/feedbackPrompt';
import './AccessibilityCheckerPage.css';

const SAMPLE_QTI = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item
  xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
  identifier="A11Y_DEMO_01"
  title="Accessible Fraction &amp; Audio Item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>A</qti-value>
    </qti-correct-response>
  </qti-response-declaration>
  <qti-item-body>
    <div style="color:#94a3b8;background:#ffffff;padding:8px;">
      Listen to the prompt and inspect the diagram below.
    </div>
    <div class="audio-trigger" data-qti-audio="https://example.com/audio.mp3">
      <span>&#9658;</span>
    </div>
    <img src="https://example.com/fraction.png" />
    <table>
      <tr><th>Fraction</th><th>Decimal</th></tr>
      <tr><td>1/2</td><td>0.5</td></tr>
    </table>
    <h6>Note: Select one answer below.</h6>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A">0.5</qti-simple-choice>
      <qti-simple-choice identifier="B">0.25</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

export default function AccessibilityCheckerPage() {
  usePageMeta({
    title: 'QTI Accessibility Checker (WCAG 2.2 AA) | QTI Elite',
    description:
      'Audit QTI 2.1, 2.2, and 3.0 XML items for WCAG 2.2 AA accessibility: alt text, ARIA labels, keyboard focus, table headers, contrast, and MathML speech.',
  });

  const [xml, setXml] = useState(SAMPLE_QTI);
  const [filter, setFilter] = useState<'all' | A11ySeverity>('all');
  const [statusMsg, setStatusMsg] = useState('');
  const [fbOpen, setFbOpen] = useState(false);

  const report = useMemo(() => auditQtiAccessibility(xml), [xml]);

  const visibleIssues = useMemo(
    () => (filter === 'all' ? report.issues : report.issues.filter((i) => i.severity === filter)),
    [report.issues, filter],
  );

  function handleAutoFix() {
    const { fixedXml, changes } = applySafeA11yFixes(xml);
    if (!changes.length) {
      setStatusMsg('No safe auto-fixes available for the remaining items.');
      return;
    }
    setXml(fixedXml);
    setStatusMsg(`Applied ${changes.length} fix(es): ${changes.join('; ')}.`);
    if (shouldTriggerFeedback('accessibility_checker', 1, true)) setFbOpen(true);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setXml(text);
    setStatusMsg(`Loaded ${file.name}.`);
    e.target.value = '';
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(xml);
    setStatusMsg('Copied QTI XML to clipboard.');
    if (shouldTriggerFeedback('accessibility_checker', 1, true)) setFbOpen(true);
  }

  return (
    <main className="a11y-tool">
      <div className="a11y-shell">
        <header className="a11y-header">
          <Link to="/" className="a11y-home" aria-label="Home" title="Back to Home">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
            </svg>
          </Link>
          <div>
            <h1>QTI Accessibility Checker</h1>
            <p className="a11y-sub">WCAG 2.2 AA &amp; IMS QTI audit for alt text, ARIA, keyboard focus, tables, MathML, and contrast.</p>
          </div>
          <div className="a11y-header-actions">
            <button type="button" onClick={() => { setXml(SAMPLE_QTI); setStatusMsg('Loaded sample item.'); }}>
              Load sample
            </button>
            <label className="a11y-upload-btn">
              Upload XML
              <input type="file" accept=".xml,.qti,text/xml" hidden onChange={handleFileUpload} />
            </label>
            <button type="button" onClick={handleCopy}>
              Copy XML
            </button>
            <button type="button" className="a11y-primary" onClick={handleAutoFix}>
              Auto-Fix Safe Issues
            </button>
          </div>
        </header>

        {statusMsg && (
          <p className="a11y-status" role="status">
            {statusMsg}
          </p>
        )}

        <div className="a11y-grid">
          <section className="a11y-card">
            <div className="a11y-card-head">
              <h2>QTI XML Source</h2>
              <button type="button" onClick={() => { setXml(''); setStatusMsg(''); }}>
                Clear
              </button>
            </div>
            <textarea
              className="a11y-editor"
              spellCheck={false}
              value={xml}
              onChange={(e) => setXml(e.target.value)}
              placeholder="Paste your QTI 2.1, 2.2, or 3.0 XML here..."
              aria-label="QTI XML Source"
            />
          </section>

          <section className="a11y-card">
            <div className="a11y-score-bar">
              <div className="a11y-score-pill" data-good={report.score >= 80}>
                <span className="a11y-score-num">{report.score}%</span>
                <span className="a11y-score-lbl">A11y Score</span>
              </div>
              <div className="a11y-counts">
                <span className="a11y-badge is-error">{report.errors} Errors</span>
                <span className="a11y-badge is-warning">{report.warnings} Warnings</span>
                <span className="a11y-badge is-pass">{report.passed} Passed</span>
              </div>
            </div>

            <div className="a11y-filters" role="tablist" aria-label="Filter audit results">
              {(['all', 'error', 'warning', 'pass'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={filter === f}
                  className={filter === f ? 'is-active' : ''}
                  onClick={() => setFilter(f)}
                >
                  {f === 'all' ? 'All' : f === 'error' ? 'Errors' : f === 'warning' ? 'Warnings' : 'Passed'}
                </button>
              ))}
            </div>

            {report.parseError ? (
              <p className="a11y-parse-error" role="alert">
                {report.parseError}
              </p>
            ) : (
              <ul className="a11y-list">
                {visibleIssues.map((issue) => (
                  <li key={issue.id} className={`a11y-item is-${issue.severity}`}>
                    <div className="a11y-item-head">
                      <span className={`a11y-dot is-${issue.severity}`} />
                      <strong>{issue.rule}</strong>
                      {issue.element && <code>{issue.element}</code>}
                    </div>
                    <p className="a11y-item-msg">{issue.message}</p>
                    <p className="a11y-item-tip">{issue.suggestion}</p>
                  </li>
                ))}
                {visibleIssues.length === 0 && (
                  <li className="a11y-empty">No items in this category.</li>
                )}
              </ul>
            )}
          </section>
        </div>
      </div>
      <FeedbackModal open={fbOpen} onClose={() => setFbOpen(false)} tool="accessibility-checker" />
    </main>
  );
}
