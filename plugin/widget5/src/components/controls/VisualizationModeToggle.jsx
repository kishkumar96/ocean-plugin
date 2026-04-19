import React from 'react';
import './VisualizationModeToggle.css';

/**
 * Toggle between WMS-only and WMS + GPU particle visualization
 * 
 * @param {boolean} isParticlesEnabled - Current particle visualization state
 * @param {Function} onToggle - Callback when toggle changes
 * @param {boolean} disabled - Whether toggle is disabled
 */
export function VisualizationModeToggle({ 
  isParticlesEnabled = false, 
  onToggle,
  disabled = false 
}) {
  const handleChange = (e) => {
    if (onToggle) {
      onToggle(e.target.checked);
    }
  };

  return (
    <div className="visualization-mode-toggle">
      <div className="toggle-container">
        <label className="toggle-label">
          <input
            type="checkbox"
            checked={isParticlesEnabled}
            onChange={handleChange}
            disabled={disabled}
            className="toggle-checkbox"
          />
          <span className="toggle-slider"></span>
        </label>
        <div className="toggle-text">
          <span className={`mode-label ${!isParticlesEnabled ? 'active' : ''}`}>
            WMS Only
          </span>
          <span className="mode-separator">|</span>
          <span className={`mode-label ${isParticlesEnabled ? 'active' : ''}`}>
            GPU Particles
          </span>
        </div>
      </div>
      {isParticlesEnabled && (
        <div className="toggle-info">
          <span className="info-badge">EXPERIMENTAL</span>
        </div>
      )}
    </div>
  );
}

export default VisualizationModeToggle;
