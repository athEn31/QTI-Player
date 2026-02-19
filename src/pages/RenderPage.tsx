import React, { useState } from 'react';
import { parseQTI } from '../utils/QTIParser';
import QTIPlayer from '../components/QTIPlayer';
import './RenderPage.css';
import XMLCodeEditor from '../components/XMLCodeEditor';
import AdBanner from '../components/AdBanner';

const RenderPage: React.FC = () => {
    const [qtiCode, setQtiCode] = useState<string>('');
    const [parsedData, setParsedData] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [errorLine, setErrorLine] = useState<number | null>(null);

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
                <div className="preview-container">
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
