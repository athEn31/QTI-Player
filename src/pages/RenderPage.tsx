import React, { useState, useMemo, useEffect } from 'react';
import { parseQTI } from '../utils/QTIParser';
import QTIPlayer from '../components/QTIPlayer';
import './RenderPage.css';
import XMLCodeEditor from '../components/XMLCodeEditor';
import AdBanner from '../components/AdBanner';
import { analyzeQTI, explainQTI, downloadTextFile } from '../utils/QTIReport';

const RenderPage: React.FC = () => {
    const [qtiCode, setQtiCode] = useState<string>('');
    const [parsedData, setParsedData] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [errorLine, setErrorLine] = useState<number | null>(null);
    const [theme, setTheme] = useState<'classic' | 'slate' | 'sunrise'>('classic');
    const [autoPreview, setAutoPreview] = useState(false);

    const base64Encode = (text: string) => {
        const bytes = new TextEncoder().encode(text);
        let binary = '';
        bytes.forEach(b => { binary += String.fromCharCode(b); });
        return btoa(binary);
    };

    const base64Decode = (b64: string) => {
        const binary = atob(b64);
        const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
        return new TextDecoder().decode(bytes);
    };

    useEffect(() => {
        const hash = window.location.hash;
        if (hash.startsWith('#qti=')) {
            try {
                const encoded = decodeURIComponent(hash.slice(5));
                const decoded = base64Decode(encoded);
                setQtiCode(decoded);
                setAutoPreview(true);
            } catch {
                // ignore invalid hash payloads
            }
        }
    }, []);

    useEffect(() => {
        if (autoPreview && qtiCode.trim()) {
            handlePreview();
            setAutoPreview(false);
        }
    }, [autoPreview, qtiCode]);

    const handlePreview = () => {
        try {
            setError(null);
            setErrorLine(null);
            if (!qtiCode.trim()) {
                setError('Please paste some QTI code first.');
                return;
            }
            const data = parseQTI(qtiCode);
            setParsedData(data);
        } catch (err: any) {
            console.error('QTI Parsing Error:', err);
            const msg = err.lineNumber
                ? `Failed to parse QTI on Line ${err.lineNumber}: ${err.message}`
                : `Failed to parse QTI: ${err.message}`;
            setError(msg);
            setErrorLine(err.lineNumber || null);
            setParsedData(null);
        }
    };

    const report = useMemo(() => {
        if (!qtiCode.trim()) return null;
        return analyzeQTI(qtiCode, parsedData);
    }, [qtiCode, parsedData]);

    const explain = useMemo(() => explainQTI(parsedData), [parsedData]);

    const handleShare = () => {
        if (!qtiCode.trim()) return;
        const encoded = base64Encode(qtiCode);
        const shareUrl = `${window.location.origin}${window.location.pathname}#qti=${encodeURIComponent(encoded)}`;
        navigator.clipboard.writeText(shareUrl);
        alert('Shareable link copied!');
    };

    const downloadReportJSON = () => {
        if (!report) return;
        downloadTextFile('qti_report.json', JSON.stringify(report, null, 2), 'application/json');
    };

    const downloadReportCSV = () => {
        if (!report) return;
        const rows = [
            ['key', 'value'],
            ['hasAssessmentTest', String(report.stats.hasAssessmentTest)],
            ['itemCount', String(report.stats.itemCount)],
            ['interactionCount', String(report.stats.interactionCount)],
            ['responseDeclarationCount', String(report.stats.responseDeclarationCount)],
            ['supportedInteractions', report.supportedInteractions.join('|')],
            ['unsupportedInteractions', report.unsupportedInteractions.join('|')],
            ['errors', report.errors.join('|')],
            ['warnings', report.warnings.join('|')]
        ];
        const csv = rows.map(r => r.map(v => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
        downloadTextFile('qti_report.csv', csv, 'text/csv');
    };

    return (
        <div className="render-page">
            <div className="editor-section">
                <div className="section-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <img src="/logo.png" alt="Logo" style={{ height: '28px', width: 'auto' }} />
                        <h2>QTI XML Source</h2>
                    </div>
                    <button className="btn-primary" onClick={handlePreview}>Preview Render</button>
                </div>
                <XMLCodeEditor
                    value={qtiCode}
                    onChange={setQtiCode}
                    errorLine={errorLine}
                    placeholder="Paste your <assessmentItem> XML here..."
                />
                {error && <div className="error-message">{error}</div>}
            </div>

            <div className="preview-section">
                <div className="section-header">
                    <div className="preview-header">
                        <h2>Live Preview</h2>
                        <div className="theme-toggle">
                            <label>Theme</label>
                            <select value={theme} onChange={(e) => setTheme(e.target.value as any)}>
                                <option value="classic">Classic</option>
                                <option value="slate">Slate</option>
                                <option value="sunrise">Sunrise</option>
                            </select>
                        </div>
                    </div>
                </div>
                <div className={`preview-container theme-${theme}`}>
                    {parsedData ? (
                        <QTIPlayer data={parsedData} />
                    ) : (
                        <div className="empty-preview">
                            <p>Your rendered question will appear here.</p>
                        </div>
                    )}
                </div>
                {report && (
                    <div className="analysis-panel">
                        <div className="analysis-header">
                            <h3>Compliance Report</h3>
                            <div className="analysis-actions">
                                <button className="btn-secondary" onClick={downloadReportJSON}>Download JSON</button>
                                <button className="btn-secondary" onClick={downloadReportCSV}>Download CSV</button>
                            </div>
                        </div>
                        {report.errors.length > 0 && (
                            <div className="analysis-block error">
                                {report.errors.map((e, i) => <div key={i}>{e}</div>)}
                            </div>
                        )}
                        {report.warnings.length > 0 && (
                            <div className="analysis-block warning">
                                {report.warnings.map((w, i) => <div key={i}>{w}</div>)}
                            </div>
                        )}
                        <div className="analysis-grid">
                            <div><b>Items</b><span>{report.stats.itemCount}</span></div>
                            <div><b>Interactions</b><span>{report.stats.interactionCount}</span></div>
                            <div><b>Responses</b><span>{report.stats.responseDeclarationCount}</span></div>
                            <div><b>Assessment Test</b><span>{report.stats.hasAssessmentTest ? 'Yes' : 'No'}</span></div>
                        </div>
                        <div className="analysis-list">
                            <b>Supported</b>
                            <span>{report.supportedInteractions.join(', ') || 'None'}</span>
                        </div>
                        <div className="analysis-list">
                            <b>Unsupported</b>
                            <span>{report.unsupportedInteractions.join(', ') || 'None'}</span>
                        </div>
                        <button className="btn-secondary" onClick={handleShare}>Copy Share Link</button>
                    </div>
                )}

                {explain && (
                    <div className="analysis-panel">
                        <h3>Explain My XML</h3>
                        {explain.type === 'assessmentTest' ? (
                            <div className="analysis-list">
                                <div><b>Title</b><span>{explain.title}</span></div>
                                <div><b>Total Items</b><span>{explain.totalItems}</span></div>
                                {explain.sections.map((s: any) => (
                                    <div key={s.identifier} className="explain-section">
                                        <div><b>Section</b><span>{s.title}</span></div>
                                        <div><b>Identifier</b><span>{s.identifier}</span></div>
                                        <div><b>Time Limit</b><span>{s.timeLimit ?? 'None'}</span></div>
                                        <div><b>Items</b><span>{s.itemCount}</span></div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="analysis-list">
                                <div><b>Title</b><span>{explain.title}</span></div>
                                <div><b>Interaction Count</b><span>{explain.interactionCount}</span></div>
                                <div><b>Interactions</b><span>{explain.interactions.join(', ') || 'None'}</span></div>
                                <div><b>Response Declarations</b><span>{explain.responseDeclarations.map((r: any) => r.identifier).join(', ') || 'None'}</span></div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Ad unit shown below the preview */}
            <AdBanner slot="3333333333" format="rectangle" />
        </div>
    );
};

export default RenderPage;
