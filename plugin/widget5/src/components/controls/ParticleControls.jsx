import React from 'react';
import './ParticleControls.css';
import { Activity, Droplets, Palette, RotateCcw, Gauge } from 'lucide-react';
import VISUALIZATION_CONFIG, { COLOR_SCHEMES } from '../../config/visualizationConfig';

/**
 * Advanced particle system controls for GPU visualization
 * Phase 1.5: User-adjustable parameters
 * 
 * @param {Object} particleConfig - Current particle configuration
 * @param {Function} onConfigChange - Callback when config changes
 * @param {Function} onReset - Callback to reset particles
 * @param {Object} performanceStats - FPS, particle count, etc.
 */
export function ParticleControls({ 
  particleConfig,
  onConfigChange,
  onReset,
  performanceStats = {}
}) {
  const handleCountChange = (e) => {
    const count = parseInt(e.target.value, 10);
    onConfigChange({ count });
  };

  const handleSpeedChange = (e) => {
    const speedFactor = parseFloat(e.target.value);
    onConfigChange({ speedFactor });
  };

  const handleFadeChange = (e) => {
    const fadeOpacity = parseFloat(e.target.value);
    onConfigChange({ fadeOpacity });
  };

  const handleLineWidthChange = (e) => {
    const lineWidth = parseFloat(e.target.value);
    onConfigChange({ lineWidth });
  };

  const handleColorSchemeChange = (e) => {
    const colorScheme = e.target.value;
    onConfigChange({ colorScheme });
  };

  // Calculate FPS color (green > 30, yellow > 20, red < 20)
  const fps = performanceStats.fps || 0;
  const fpsColor = fps > 30 ? '#4caf50' : fps > 20 ? '#ff9800' : '#f44336';

  return (
    <div className="particle-controls">
      <div className="controls-header">
        <Activity size={18} />
        <span className="controls-title">Particle System</span>
      </div>

      {/* Performance Stats */}
      {performanceStats.fps !== undefined && (
        <div className="performance-stats">
          <div className="stat-item">
            <Gauge size={14} />
            <span className="stat-label">FPS:</span>
            <span className="stat-value" style={{ color: fpsColor }}>
              {fps.toFixed(0)}
            </span>
          </div>
          <div className="stat-item">
            <Droplets size={14} />
            <span className="stat-label">Particles:</span>
            <span className="stat-value">
              {((particleConfig.count || 0) / 1000).toFixed(1)}k
            </span>
          </div>
        </div>
      )}

      {/* Particle Count Slider */}
      <div className="control-group">
        <label className="control-label">
          <Droplets size={14} />
          <span>Particle Count</span>
          <span className="control-value">
            {(particleConfig.count || 1000).toLocaleString()}
          </span>
        </label>
        <input
          type="range"
          min={VISUALIZATION_CONFIG.performance.minParticles}
          max={VISUALIZATION_CONFIG.performance.maxParticles}
          step={1024}
          value={particleConfig.count || 1000}
          onChange={handleCountChange}
          className="control-slider"
        />
        <div className="slider-labels">
          <span>{(VISUALIZATION_CONFIG.performance.minParticles / 1000).toFixed(0)}k</span>
          <span>{(VISUALIZATION_CONFIG.performance.maxParticles / 1000).toFixed(0)}k</span>
        </div>
      </div>

      {/* Animation Speed Slider */}
      <div className="control-group">
        <label className="control-label">
          <Activity size={14} />
          <span>Speed Factor</span>
          <span className="control-value">
            {(particleConfig.speedFactor || 5.0).toFixed(1)}x
          </span>
        </label>
        <input
          type="range"
          min={0.5}
          max={20.0}
          step={0.5}
          value={particleConfig.speedFactor || 5.0}
          onChange={handleSpeedChange}
          className="control-slider"
        />
        <div className="slider-labels">
          <span>Slow</span>
          <span>Fast</span>
        </div>
      </div>

      {/* Trail Fade Slider */}
      <div className="control-group">
        <label className="control-label">
          <Activity size={14} />
          <span>Trail Fade</span>
          <span className="control-value">
            {((1 - (particleConfig.fadeOpacity || 0.98)) * 100).toFixed(0)}%
          </span>
        </label>
        <input
          type="range"
          min={0.90}
          max={0.99}
          step={0.01}
          value={particleConfig.fadeOpacity || 0.98}
          onChange={handleFadeChange}
          className="control-slider"
        />
        <div className="slider-labels">
          <span>Short</span>
          <span>Long</span>
        </div>
      </div>

      {/* Line Width Slider */}
      <div className="control-group">
        <label className="control-label">
          <Activity size={14} />
          <span>Line Width</span>
          <span className="control-value">
            {(particleConfig.lineWidth || 2.0).toFixed(1)}px
          </span>
        </label>
        <input
          type="range"
          min={0.5}
          max={5.0}
          step={0.5}
          value={particleConfig.lineWidth || 2.0}
          onChange={handleLineWidthChange}
          className="control-slider"
        />
        <div className="slider-labels">
          <span>Thin</span>
          <span>Thick</span>
        </div>
      </div>

      {/* Color Scheme Selector */}
      <div className="control-group">
        <label className="control-label">
          <Palette size={14} />
          <span>Color Scheme</span>
        </label>
        <select
          value={particleConfig.colorScheme || 'viridis'}
          onChange={handleColorSchemeChange}
          className="control-select"
        >
          {Object.keys(COLOR_SCHEMES).map(scheme => (
            <option key={scheme} value={scheme}>
              {scheme.charAt(0).toUpperCase() + scheme.slice(1)}
            </option>
          ))}
        </select>
        {/* Color Preview */}
        <div className="color-preview">
          {COLOR_SCHEMES[particleConfig.colorScheme || 'viridis'].map((color, i) => (
            <div
              key={i}
              className="color-swatch"
              style={{ backgroundColor: `rgb(${color.join(',')})` }}
            />
          ))}
        </div>
      </div>

      {/* Reset Button */}
      <button
        onClick={onReset}
        className="reset-button"
        title="Reset particles to random positions"
      >
        <RotateCcw size={16} />
        <span>Reset Particles</span>
      </button>

      {/* Info Note */}
      <div className="control-info">
        <div className="info-icon">ℹ️</div>
        <div className="info-text">
          <strong>Phase 2:</strong> Particles will follow real ocean currents with GPU acceleration.
          Current demo shows random positions.
        </div>
      </div>
    </div>
  );
}

export default ParticleControls;
