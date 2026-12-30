import React, { useState, useEffect, useCallback } from 'react';
import { parseQTI } from '../utils/QTIParser';
import { diagnoseXML } from '../utils/XMLDiagnostics';
import type { Diagnostic } from '../utils/XMLDiagnostics';
import QTIPlayer from '../components/QTIPlayer';
import { usePageMeta } from '../hooks/usePageMeta';
import { usePersistedState } from '../hooks/usePersistedState';
import './RenderPage.css';
import XMLCodeEditor from '../components/XMLCodeEditor';
import AdBanner from '../components/AdBanner';


const RenderPage: React.FC = () => {
    const [qtiCode, setQtiCode] = usePersistedState<string>('qti_render_code', '');
    const [parsedData, setParsedData] = useState<any>(null);
    const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
    const [theme] = useState<'classic' | 'slate' | 'sunrise'>('classic');
    const [autoPreview, setAutoPreview] = useState(false);

    usePageMeta({
      title: 'QTI Player & Validator | Preview QTI Items Online',
      description: 'Paste QTI XML to preview interactions, validate scoring, and test items instantly with the QTI player. Fast feedback for assessment teams.',
      keywords: 'QTI converter, QTI player, QTI quiz tool, online QTI generator, QTI validator, QTI XML',
      canonicalUrl: 'https://qti-player-phi.vercel.app/render',
      ogTitle: 'QTI Player & Validator | Preview QTI Items Online',
      ogDescription: 'Preview and validate QTI assessment items with instant rendering and diagnostics.'
    });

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

    // Run diagnostics and auto-re-render whenever code changes (debounced)
    useEffect(() => {
        if (!qtiCode.trim()) {
            setDiagnostics([]);
            setParsedData(null);
            return;
        }
        const timer = setTimeout(() => {
            const diags = diagnoseXML(qtiCode);
            setDiagnostics(diags);
            try {
                const data = parseQTI(qtiCode);
                setParsedData(data);
            } catch {
                setParsedData(null);
            }
        }, 500);
        return () => clearTimeout(timer);
    }, [qtiCode]);

    const handlePreview = useCallback(() => {
        const diags = diagnoseXML(qtiCode);
        setDiagnostics(diags);

        if (!qtiCode.trim()) return;

        // Block render only on actual errors
        const hasErrors = diags.some((d) => d.severity === 'error');

        try {
            const data = parseQTI(qtiCode);
            setParsedData(data);
        } catch (err: any) {
            console.error('QTI Parsing Error:', err);
            // The diagnostics engine already captured the error
            if (!hasErrors) {
                // Edge case: parser threw but diagnostics didn't catch it
                const line = err.lineNumber || 1;
                setDiagnostics((prev) => [
                    ...prev,
                    {
                        line,
                        severity: 'error' as const,
                        message: err.message || 'Failed to parse QTI XML',
                        source: 'xml',
                        code: 'xml-parse-error',
                    },
                ]);
            }
            setParsedData(null);
        }
    }, [qtiCode]);

    const errorCount = diagnostics.filter((d) => d.severity === 'error').length;



    return (
        <div className="render-page">
            <div className="editor-section">
                <div className="section-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <img src="/logo.png" alt="Logo" style={{ height: '28px', width: 'auto' }} />
                        <h2>QTI XML Source</h2>
                        {errorCount > 0 && (
                            <div className="header-diag-summary">
                                <span className="header-badge header-badge-error">� {errorCount}</span>
                            </div>
                        )}
                    </div>
                    <button className="btn-primary" onClick={handlePreview}>Preview Render</button>
                </div>
                <XMLCodeEditor
                    value={qtiCode}
                    onChange={setQtiCode}
                    diagnostics={diagnostics}
                    placeholder="Paste your <assessmentItem> XML here..."
                />
            </div>

            <div className="preview-section">
                <div className="section-header">
                    <h2>Live Preview</h2>
                </div>
                <div className={`preview-container theme-${theme}`} role="region" aria-label="Live Preview" tabIndex={0}>
                    {parsedData ? (
                        <QTIPlayer data={parsedData} />
                    ) : (
                        <div className="empty-preview">
                            <p>Your rendered question will appear here.</p>
                        </div>
                    )}
                    <AdBanner slot="3333333333" format="rectangle" />
                </div>
            </div>
        </div>
    );
};

export default RenderPage;
