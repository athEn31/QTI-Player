import React, { useRef, useState, useEffect, useCallback } from 'react';
import type { DrawingState } from '../../types/builder';

interface Props {
    state: DrawingState;
    onChange: (newState: DrawingState) => void;
}

type Tool = 'pen' | 'line' | 'rectangle' | 'ellipse' | 'eraser';

const ALL_TOOLS: { value: Tool; label: string }[] = [
    { value: 'pen', label: 'Pen' },
    { value: 'line', label: 'Line' },
    { value: 'rectangle', label: 'Rectangle' },
    { value: 'ellipse', label: 'Ellipse' },
    { value: 'eraser', label: 'Eraser' },
];

const DrawingBuilder: React.FC<Props> = ({ state, onChange }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [activeTool, setActiveTool] = useState<Tool>('pen');
    const [isDrawing, setIsDrawing] = useState(false);
    const [startPos, setStartPos] = useState<{ x: number; y: number } | null>(null);
    const [snapshot, setSnapshot] = useState<ImageData | null>(null);

    const getCtx = useCallback(() => canvasRef.current?.getContext('2d') || null, []);

    // Initialize / clear canvas
    useEffect(() => {
        const ctx = getCtx();
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, state.canvasWidth, state.canvasHeight);
        if (state.backgroundImage) {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                ctx.drawImage(img, 0, 0, state.canvasWidth, state.canvasHeight);
            };
            img.src = state.backgroundImage;
        }
    }, [state.canvasWidth, state.canvasHeight, state.backgroundImage]);

    const getPos = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const rect = canvasRef.current!.getBoundingClientRect();
        const scaleX = state.canvasWidth / rect.width;
        const scaleY = state.canvasHeight / rect.height;
        return {
            x: (e.clientX - rect.left) * scaleX,
            y: (e.clientY - rect.top) * scaleY,
        };
    };

    const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const ctx = getCtx();
        if (!ctx) return;
        setIsDrawing(true);
        const pos = getPos(e);
        setStartPos(pos);

        if (activeTool === 'pen' || activeTool === 'eraser') {
            ctx.beginPath();
            ctx.moveTo(pos.x, pos.y);
            ctx.strokeStyle = activeTool === 'eraser' ? '#ffffff' : state.strokeColor;
            ctx.lineWidth = activeTool === 'eraser' ? state.strokeWidth * 3 : state.strokeWidth;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
        }

        // Save snapshot for shape tools
        if (['line', 'rectangle', 'ellipse'].includes(activeTool)) {
            setSnapshot(ctx.getImageData(0, 0, state.canvasWidth, state.canvasHeight));
        }
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (!isDrawing) return;
        const ctx = getCtx();
        if (!ctx) return;
        const pos = getPos(e);

        if (activeTool === 'pen' || activeTool === 'eraser') {
            ctx.lineTo(pos.x, pos.y);
            ctx.stroke();
        } else if (startPos && snapshot) {
            ctx.putImageData(snapshot, 0, 0);
            ctx.strokeStyle = state.strokeColor;
            ctx.lineWidth = state.strokeWidth;
            ctx.lineCap = 'round';

            if (activeTool === 'line') {
                ctx.beginPath();
                ctx.moveTo(startPos.x, startPos.y);
                ctx.lineTo(pos.x, pos.y);
                ctx.stroke();
            } else if (activeTool === 'rectangle') {
                ctx.beginPath();
                ctx.strokeRect(startPos.x, startPos.y, pos.x - startPos.x, pos.y - startPos.y);
            } else if (activeTool === 'ellipse') {
                const cx = (startPos.x + pos.x) / 2;
                const cy = (startPos.y + pos.y) / 2;
                const rx = Math.abs(pos.x - startPos.x) / 2;
                const ry = Math.abs(pos.y - startPos.y) / 2;
                ctx.beginPath();
                ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
                ctx.stroke();
            }
        }
    };

    const handleMouseUp = () => {
        setIsDrawing(false);
        setStartPos(null);
        setSnapshot(null);
    };

    const handleClear = () => {
        const ctx = getCtx();
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, state.canvasWidth, state.canvasHeight);
    };

    const toggleTool = (tool: Tool) => {
        const exists = state.tools.includes(tool);
        const next = exists ? state.tools.filter(t => t !== tool) : [...state.tools, tool];
        onChange({ ...state, tools: next as Tool[] });
    };

    return (
        <div className="interaction-builder">
            <div className="builder-row">
                <div className="field-group">
                    <label>Canvas Width</label>
                    <input
                        type="number"
                        min="200"
                        max="1200"
                        value={state.canvasWidth}
                        onChange={e => onChange({ ...state, canvasWidth: parseInt(e.target.value) || 600 })}
                    />
                </div>
                <div className="field-group">
                    <label>Canvas Height</label>
                    <input
                        type="number"
                        min="200"
                        max="1200"
                        value={state.canvasHeight}
                        onChange={e => onChange({ ...state, canvasHeight: parseInt(e.target.value) || 400 })}
                    />
                </div>
            </div>

            <div className="builder-row">
                <div className="field-group">
                    <label>Stroke Color</label>
                    <input
                        type="color"
                        value={state.strokeColor}
                        onChange={e => onChange({ ...state, strokeColor: e.target.value })}
                    />
                </div>
                <div className="field-group">
                    <label>Stroke Width</label>
                    <input
                        type="range"
                        min="1"
                        max="20"
                        value={state.strokeWidth}
                        onChange={e => onChange({ ...state, strokeWidth: parseInt(e.target.value) || 2 })}
                    />
                    <span className="range-value">{state.strokeWidth}px</span>
                </div>
            </div>

            <div className="field-group">
                <label>Background Image URL (Optional)</label>
                <input
                    type="text"
                    value={state.backgroundImage}
                    onChange={e => onChange({ ...state, backgroundImage: e.target.value })}
                    placeholder="https://example.com/image.png"
                />
            </div>

            <div className="drawing-tools-config">
                <h4>Available Tools for Learner</h4>
                <p className="help-text">Select which drawing tools will be available to the student.</p>
                <div className="tool-toggles">
                    {ALL_TOOLS.map(tool => (
                        <label key={tool.value} className="tool-toggle-item">
                            <input
                                type="checkbox"
                                checked={state.tools.includes(tool.value)}
                                onChange={() => toggleTool(tool.value)}
                            />
                            {tool.label}
                        </label>
                    ))}
                </div>
            </div>

            <div className="field-group">
                <label>Expected Answer Description</label>
                <textarea
                    value={state.expectedDescription}
                    onChange={e => onChange({ ...state, expectedDescription: e.target.value })}
                    placeholder="Describe what a correct drawing should contain (for manual grading reference)..."
                    rows={3}
                />
            </div>

            <div className="drawing-preview-section">
                <h4>Canvas Preview</h4>
                <p className="help-text">Try drawing below to test the canvas. This is how the student will interact with it.</p>
                <div className="drawing-toolbar">
                    {state.tools.map(tool => (
                        <button
                            key={tool}
                            className={`drawing-tool-btn ${activeTool === tool ? 'active' : ''}`}
                            onClick={() => setActiveTool(tool)}
                        >
                            {tool.charAt(0).toUpperCase() + tool.slice(1)}
                        </button>
                    ))}
                    <button className="drawing-tool-btn clear-btn" onClick={handleClear}>Clear</button>
                </div>
                <canvas
                    ref={canvasRef}
                    width={state.canvasWidth}
                    height={state.canvasHeight}
                    className="drawing-canvas-preview"
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                />
            </div>
        </div>
    );
};

export default DrawingBuilder;
