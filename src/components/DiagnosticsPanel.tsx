import React, { useState } from 'react';
import type { Diagnostic } from '../utils/XMLDiagnostics';
import './DiagnosticsPanel.css';

interface DiagnosticsPanelProps {
    diagnostics: Diagnostic[];
    onGoToLine?: (line: number) => void;
}

const DiagnosticsPanel: React.FC<DiagnosticsPanelProps> = ({ diagnostics, onGoToLine }) => {
    const [collapsed, setCollapsed] = useState(false);

    const errorCount = diagnostics.filter((d) => d.severity === 'error').length;

    if (errorCount === 0) return null;

    const errors = diagnostics.filter((d) => d.severity === 'error');

    return (
        <div className={`diagnostics-panel ${collapsed ? 'collapsed' : ''}`}>
            <div className="diag-panel-header" onClick={() => setCollapsed((c) => !c)}>
                <div className="diag-panel-title">
                    <span className="diag-panel-icon">{collapsed ? '▸' : '▾'}</span>
                    <span>PROBLEMS</span>
                </div>
                <div className="diag-panel-badges">
                    <span className="diag-badge severity-error active">
                        <span className="badge-icon">✕</span>
                        {errorCount}
                    </span>
                </div>
            </div>

            {!collapsed && (
                <div className="diag-panel-body">
                    {errors.map((d, i) => (
                        <div
                            key={i}
                            className="diag-row severity-error"
                            onClick={() => onGoToLine?.(d.line)}
                            title={`Go to line ${d.line}`}
                        >
                            <span className="diag-row-icon severity-error">✕</span>
                            <span className="diag-row-msg">{d.message}</span>
                            <span className="diag-row-location">
                                [{d.source}] Ln {d.line}{d.column ? `, Col ${d.column}` : ''}
                            </span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default DiagnosticsPanel;
