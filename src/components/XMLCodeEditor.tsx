import React, { useRef, useEffect, useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Diagnostic, QuickFix } from '../utils/XMLDiagnostics';
import './XMLCodeEditor.css';

interface XMLCodeEditorProps {
    value: string;
    onChange?: (value: string) => void;
    readOnly?: boolean;
    placeholder?: string;
    className?: string;
    diagnostics?: Diagnostic[];
    /** Called when a quick-fix replaces a line */
    onApplyFix?: (line: number, newLineText: string) => void;
}

/** Tooltip rendered via portal so it is never clipped by overflow:hidden parents. */
const GutterTooltip: React.FC<{
    diags: Diagnostic[];
    anchorRect: DOMRect;
    onApplyFix: (line: number, fix: QuickFix) => void;
}> = ({ diags, anchorRect, onApplyFix }) => {
    const tooltipRef = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

    useEffect(() => {
        const el = tooltipRef.current;
        if (!el) return;
        const tooltipH = el.offsetHeight;
        let top = anchorRect.top + anchorRect.height / 2 - tooltipH / 2;
        const left = anchorRect.right + 10;
        // Clamp so it doesn't overflow viewport
        if (top < 8) top = 8;
        if (top + tooltipH > window.innerHeight - 8) top = window.innerHeight - 8 - tooltipH;
        setPos({ top, left });
    }, [anchorRect]);

    return createPortal(
        <div
            ref={tooltipRef}
            className="gutter-tooltip visible"
            style={{ top: pos.top, left: pos.left }}
        >
            {diags.map((d, i) => (
                <div key={i} className="gutter-tooltip-row">
                    <span className="gutter-tooltip-msg">{d.message}</span>
                    {d.code && <span className="gutter-tooltip-code">{d.source}({d.code})</span>}
                    {d.quickFixes && d.quickFixes.length > 0 && (
                        <div className="gutter-tooltip-fixes">
                            {d.quickFixes.map((fix, fi) => (
                                <button
                                    key={fi}
                                    className="quick-fix-btn"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onApplyFix(d.line, fix);
                                    }}
                                >
                                    ⚡ {fix.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            ))}
        </div>,
        document.body
    );
};

const XMLCodeEditor: React.FC<XMLCodeEditorProps> = ({
    value,
    onChange,
    readOnly = false,
    placeholder = 'Paste your XML here...',
    className = '',
    diagnostics = [],
    onApplyFix,
}) => {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const lineNumbersRef = useRef<HTMLDivElement>(null);
    const preRef = useRef<HTMLPreElement>(null);
    const highlightRef = useRef<HTMLDivElement>(null);

    // Which line's tooltip is visible (hovered or pinned)
    const [hoveredLine, setHoveredLine] = useState<number | null>(null);
    const [pinnedLine, setPinnedLine] = useState<number | null>(null);
    const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
    const iconRefs = useRef<Map<number, HTMLSpanElement>>(new Map());

    const activeLine = pinnedLine ?? hoveredLine;

    // Build a map: line → diagnostics
    const diagByLine = new Map<number, Diagnostic[]>();
    diagnostics.forEach((d) => {
        if (!diagByLine.has(d.line)) diagByLine.set(d.line, []);
        diagByLine.get(d.line)!.push(d);
    });

    const lines = value.split('\n');
    const lineNumbers = Array.from({ length: Math.max(lines.length, 1) }, (_, i) => i + 1);

    // Sync scrolling across gutter and highlight layer
    const handleScroll = useCallback(() => {
        const scrollTop = textareaRef.current?.scrollTop || preRef.current?.scrollTop || 0;
        const scrollLeft = textareaRef.current?.scrollLeft || preRef.current?.scrollLeft || 0;

        if (lineNumbersRef.current) lineNumbersRef.current.scrollTop = scrollTop;
        if (highlightRef.current) {
            highlightRef.current.scrollTop = scrollTop;
            highlightRef.current.scrollLeft = scrollLeft;
        }
    }, []);

    useEffect(() => {
        handleScroll();
    }, [value, diagnostics, handleScroll]);

    // Close pinned tooltip when diagnostics change
    useEffect(() => {
        setPinnedLine(null);
        setHoveredLine(null);
    }, [diagnostics]);

    // Update anchor rect when active line changes
    useEffect(() => {
        if (activeLine != null) {
            const el = iconRefs.current.get(activeLine);
            if (el) setAnchorRect(el.getBoundingClientRect());
            else setAnchorRect(null);
        } else {
            setAnchorRect(null);
        }
    }, [activeLine]);

    // Close pinned tooltip on outside click
    useEffect(() => {
        if (pinnedLine == null) return;
        const handler = (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            if (target.closest('.gutter-tooltip') || target.closest('.gutter-error-icon')) return;
            setPinnedLine(null);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [pinnedLine]);

    const handleApplyFix = (line: number, fix: QuickFix) => {
        if (onApplyFix) {
            onApplyFix(line, fix.replaceLine);
        } else if (onChange) {
            const updated = [...lines];
            updated[line - 1] = fix.replaceLine;
            onChange(updated.join('\n'));
        }
    };

    const handleIconClick = (num: number) => {
        setPinnedLine((prev) => (prev === num ? null : num));
    };

    return (
        <div className={`xml-code-editor-container ${readOnly ? 'read-only' : ''} ${className}`}>
            {/* ── Gutter ─────────────────── */}
            <div className="line-numbers-gutter" ref={lineNumbersRef}>
                {lineNumbers.map((num) => {
                    const diags = diagByLine.get(num);
                    const hasError = !!diags && diags.length > 0;
                    return (
                        <div
                            key={num}
                            className={`line-number ${hasError ? 'gutter-error' : ''}`}
                        >
                            {hasError ? (
                                <span
                                    className="gutter-error-icon"
                                    ref={(el) => { if (el) iconRefs.current.set(num, el); else iconRefs.current.delete(num); }}
                                    onClick={() => handleIconClick(num)}
                                    onMouseEnter={() => setHoveredLine(num)}
                                    onMouseLeave={() => setHoveredLine(null)}
                                >
                                    ●
                                </span>
                            ) : null}
                            {num}
                        </div>
                    );
                })}
            </div>

            {/* ── Tooltip portal ── */}
            {activeLine != null && anchorRect && diagByLine.has(activeLine) && (
                <GutterTooltip
                    diags={diagByLine.get(activeLine)!}
                    anchorRect={anchorRect}
                    onApplyFix={handleApplyFix}
                />
            )}

            {/* ── Editor area ─────────────── */}
            <div className="editor-workspace">
                {/* Highlight layer — colored line backgrounds */}
                <div className="highlight-layer" ref={highlightRef}>
                    {lineNumbers.map((num) => {
                        const hasError = diagByLine.has(num);
                        return (
                            <div
                                key={num}
                                className={`highlight-line ${hasError ? 'highlight-error' : ''}`}
                            />
                        );
                    })}
                </div>

                {readOnly ? (
                    <pre className="xml-display" ref={preRef} onScroll={handleScroll}>
                        <code>{value}</code>
                    </pre>
                ) : (
                    <textarea
                        ref={textareaRef}
                        className="xml-input"
                        value={value}
                        onChange={(e) => onChange?.(e.target.value)}
                        onScroll={handleScroll}
                        placeholder={placeholder}
                        spellCheck={false}
                    />
                )}
            </div>
        </div>
    );
};

export default XMLCodeEditor;
