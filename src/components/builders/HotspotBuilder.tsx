import React, { useState, useRef } from 'react';
import type { HotspotState, Hotspot } from '../../types/builder';

interface Props {
    state: HotspotState;
    onChange: (newState: HotspotState) => void;
}

const HotspotBuilder: React.FC<Props> = ({ state, onChange }) => {
    const imgRef = useRef<HTMLImageElement>(null);
    const [activeHotspot, setActiveHotspot] = useState<number | null>(null);

    const addHotspot = () => {
        const newId = `hotspot_${state.hotspots.length + 1}`;
        onChange({
            ...state,
            hotspots: [...state.hotspots, { identifier: newId, shape: 'rect', coords: '0,0,50,50', isCorrect: false }]
        });
    };

    const updateHotspot = (index: number, updates: Partial<Hotspot>) => {
        const newHotspots = [...state.hotspots];
        newHotspots[index] = { ...newHotspots[index], ...updates };
        onChange({ ...state, hotspots: newHotspots });
    };

    const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
        if (activeHotspot === null || !imgRef.current) return;

        const rect = imgRef.current.getBoundingClientRect();
        const x = Math.round(e.clientX - rect.left);
        const y = Math.round(e.clientY - rect.top);

        const hs = state.hotspots[activeHotspot];
        let newCoords = hs.coords;

        if (hs.shape === 'rect') {
            // Just set start point or end point logic (simplified)
            newCoords = `${x},${y},${x + 50},${y + 50}`;
        } else if (hs.shape === 'circle') {
            newCoords = `${x},${y},25`;
        } else if (hs.shape === 'poly') {
            newCoords += (newCoords ? `,${x},${y}` : `${x},${y}`);
        }

        updateHotspot(activeHotspot, { coords: newCoords });
    };

    return (
        <div className="interaction-builder">
            <div className="field-group">
                <label>Image URL</label>
                <input
                    type="text"
                    value={state.imageUrl}
                    onChange={e => onChange({ ...state, imageUrl: e.target.value })}
                    placeholder="https://example.com/image.png"
                />
            </div>

            <div className="builder-row">
                <div className="field-group">
                    <label>Image Width (px)</label>
                    <input
                        type="number"
                        value={state.width}
                        onChange={e => onChange({ ...state, width: parseInt(e.target.value) || 0 })}
                    />
                </div>
                <div className="field-group">
                    <label>Image Height (px)</label>
                    <input
                        type="number"
                        value={state.height}
                        onChange={e => onChange({ ...state, height: parseInt(e.target.value) || 0 })}
                    />
                </div>
                <div className="field-group">
                    <label>Max Choices</label>
                    <input
                        type="number"
                        value={state.maxChoices}
                        onChange={e => onChange({ ...state, maxChoices: parseInt(e.target.value) || 1 })}
                    />
                </div>
            </div>

            <div className="hotspot-helper">
                <h4>Coordinate Helper</h4>
                <p className="help-text">Select a hotspot below, then click on the image to set coordinates.</p>
                <div className="image-preview-container" style={{ position: 'relative', display: 'inline-block' }}>
                    {state.imageUrl && (
                        <img
                            ref={imgRef}
                            src={state.imageUrl}
                            alt="Hotspot Stimulus"
                            onClick={handleImageClick}
                            style={{ width: state.width || 'auto', height: state.height || 'auto', cursor: activeHotspot !== null ? 'crosshair' : 'default' }}
                        />
                    )}
                    {/* Simple overlays for visualization could go here */}
                </div>
            </div>

            <div className="hotspots-list">
                <h4>Hotspots</h4>
                {state.hotspots.map((hs, index) => (
                    <div key={index} className={`option-item ${activeHotspot === index ? 'active' : ''}`} onClick={() => setActiveHotspot(index)}>
                        <input
                            type="checkbox"
                            checked={hs.isCorrect}
                            onChange={e => updateHotspot(index, { isCorrect: e.target.checked })}
                            onClick={e => e.stopPropagation()}
                        />
                        <select value={hs.shape} onChange={e => updateHotspot(index, { shape: e.target.value as any })}>
                            <option value="rect">Rectangle</option>
                            <option value="circle">Circle</option>
                            <option value="poly">Polygon</option>
                        </select>
                        <input
                            type="text"
                            className="id-input"
                            value={hs.identifier}
                            onChange={e => updateHotspot(index, { identifier: e.target.value })}
                        />
                        <input
                            type="text"
                            value={hs.coords}
                            placeholder="x1,y1,x2,y2..."
                            onChange={e => updateHotspot(index, { coords: e.target.value })}
                        />
                        <button className="btn-icon delete" onClick={(e) => { e.stopPropagation(); onChange({ ...state, hotspots: state.hotspots.filter((_, i) => i !== index) }); }}>×</button>
                    </div>
                ))}
                <button className="btn-secondary" onClick={addHotspot}>{'+\u00A0\u00A0Add Hotspot'}</button>
            </div>
        </div>
    );
};

export default HotspotBuilder;
