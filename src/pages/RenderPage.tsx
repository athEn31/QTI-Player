import React, { useState, useMemo, useEffect } from 'react';
import { parseQTI } from '../utils/QTIParser';
import QTIPlayer from '../components/QTIPlayer';
import { usePageMeta } from '../hooks/usePageMeta';
import './RenderPage.css';
import XMLCodeEditor from '../components/XMLCodeEditor';
import AdBanner from '../components/AdBanner';


const RenderPage: React.FC = () => {
    const [qtiCode, setQtiCode] = useState<string>('');
    const [parsedData, setParsedData] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [errorLine, setErrorLine] = useState<number | null>(null);
    const [theme, setTheme] = useState<'classic' | 'slate' | 'sunrise'>('classic');
    const [autoPreview, setAutoPreview] = useState(false);

    usePageMeta({
      title: 'QTI Renderer - Preview & Validate Assessment Items',
      description: 'Render and preview QTI assessment items in real-time. Paste your QTI XML, validate compliance, and test interactions instantly with our QTI player.',
      keywords: 'QTI renderer, QTI validator, assessment preview, QTI player, test items, e-learning',
      canonicalUrl: 'https://qti-elite.com/render',
      ogTitle: 'QTI Renderer - Preview Assessment Items in Real-Time',
      ogDescription: 'Instantly render and validate QTI assessment items with inline preview and compliance reporting.'
    });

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
                    <h2>Live Preview</h2>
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
            </div>

            {/* Ad unit shown below the preview */}
            <AdBanner slot="3333333333" format="rectangle" />
        </div>
    );
};

export default RenderPage;
