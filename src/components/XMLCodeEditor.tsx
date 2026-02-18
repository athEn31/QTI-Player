import React, { useRef, useEffect } from 'react';
import './XMLCodeEditor.css';

interface XMLCodeEditorProps {
    value: string;
    onChange?: (value: string) => void;
    readOnly?: boolean;
    placeholder?: string;
    className?: string;
    errorLine?: number | null;
}

const XMLCodeEditor: React.FC<XMLCodeEditorProps> = ({
    value,
    onChange,
    readOnly = false,
    placeholder = 'Paste your XML here...',
    className = '',
    errorLine = null
}) => {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const lineNumbersRef = useRef<HTMLDivElement>(null);
    const preRef = useRef<HTMLPreElement>(null);
    const highlightRef = useRef<HTMLDivElement>(null);

    // Sync line numbers count
    const lines = value.split('\n');
    const lineNumbers = Array.from({ length: Math.max(lines.length, 1) }, (_, i) => i + 1);

    // Sync scrolling
    const handleScroll = () => {
        const scrollTop = textareaRef.current?.scrollTop || preRef.current?.scrollTop || 0;
        const scrollLeft = textareaRef.current?.scrollLeft || preRef.current?.scrollLeft || 0;

        if (lineNumbersRef.current) {
            lineNumbersRef.current.scrollTop = scrollTop;
        }
        if (highlightRef.current) {
            highlightRef.current.scrollTop = scrollTop;
            highlightRef.current.scrollLeft = scrollLeft;
        }
    };

    // Ensure line numbers update on mount and value change
    useEffect(() => {
        handleScroll();
    }, [value, errorLine]);

    return (
        <div className={`xml-code-editor-container ${readOnly ? 'read-only' : ''} ${className}`}>
            <div className="line-numbers-gutter" ref={lineNumbersRef}>
                {lineNumbers.map(num => (
                    <div
                        key={num}
                        className={`line-number ${errorLine === num ? 'has-error' : ''}`}
                    >
                        {num}
                    </div>
                ))}
            </div>
            <div className="editor-workspace">
                <div className="highlight-layer" ref={highlightRef}>
                    {lineNumbers.map(num => (
                        <div
                            key={num}
                            className={`highlight-line ${errorLine === num ? 'error-highlight' : ''}`}
                        />
                    ))}
                </div>
                {readOnly ? (
                    <pre
                        className="xml-display"
                        ref={preRef}
                        onScroll={handleScroll}
                    >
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
