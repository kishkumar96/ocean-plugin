import React, { useMemo, useEffect, useRef } from 'react';
import DeckGL from '@deck.gl/react';
import { useDeckGLSync } from '../../hooks/useDeckGLSync';
import { useParticleSystem } from '../../hooks/useParticleSystem';
import ParticleFlowLayer from '../../layers/ParticleFlowLayer';

/**
 * DeckGL Overlay Component - Phase 1 Implementation
 * 
 * Renders deck.gl layers synchronized with Leaflet map
 * Phase 1: Proof of concept with ScatterplotLayer
 * Phase 2: Full GPU particle system with custom shaders
 * 
 * @param {L.Map} leafletMap - Leaflet map instance to sync with
 * @param {Object} flowData - Flow field data (u, v, lon, lat)
 * @param {number} timeIndex - Current timestep index
 * @param {boolean} isActive - Whether overlay is enabled
 * @param {Object} config - Visualization configuration overrides
 */
export function DeckGLOverlay({ 
  leafletMap,
  flowData,
  timeIndex,
  isActive = true,
  config = {}, // eslint-disable-line no-unused-vars
  onParticleConfigChange, // Callback for config changes
  onPerformanceUpdate // Callback for FPS stats
}) {
  // Sync viewport with Leaflet
  const { viewState, onViewStateChange } = useDeckGLSync(leafletMap);
  
  // Manage particle system
  const { 
    isReady,
    particleConfig,
    resetParticles,
    updateConfig
  } = useParticleSystem(flowData, timeIndex);

  // Expose particle config and controls to parent via callbacks
  React.useEffect(() => {
    if (onParticleConfigChange) {
      onParticleConfigChange({
        config: particleConfig,
        resetParticles,
        updateConfig
      });
    }
  }, [particleConfig, resetParticles, updateConfig, onParticleConfigChange]);

  // Performance tracking (FPS monitoring)
  const frameTimesRef = useRef([]);
  const lastFrameTimeRef = useRef(performance.now());
  const animationFrameRef = useRef(null);

  useEffect(() => {
    if (!isActive || !onPerformanceUpdate) return;

    const trackPerformance = () => {
      const now = performance.now();
      const deltaTime = now - lastFrameTimeRef.current;
      lastFrameTimeRef.current = now;

      // Store last 60 frame times for averaging
      frameTimesRef.current.push(deltaTime);
      if (frameTimesRef.current.length > 60) {
        frameTimesRef.current.shift();
      }

      // Calculate average FPS every 30 frames
      if (frameTimesRef.current.length >= 30) {
        const avgFrameTime = frameTimesRef.current.reduce((a, b) => a + b, 0) / frameTimesRef.current.length;
        const fps = 1000 / avgFrameTime;
        
        onPerformanceUpdate({
          fps,
          frameTime: avgFrameTime,
          particleCount: particleConfig.count,
        });
      }

      animationFrameRef.current = requestAnimationFrame(trackPerformance);
    };

    trackPerformance();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isActive, particleConfig.count, onPerformanceUpdate]);

  // Phase 1 demo (ScatterplotLayer) replaced by Phase 2 GPU ParticleFlowLayer

  /**
   * Build deck.gl layers
   * Phase 2: ParticleFlowLayer with GPU rendering (CPU updates for now)
   * Phase 1: ScatterplotLayer demo fallback
   */
  const layers = useMemo(() => {
    if (!isActive || !isReady) {
      return [];
    }

    // Phase 2: Use GPU ParticleFlowLayer (even with null flowData for demo)
    console.log('[DeckGLOverlay] Using ParticleFlowLayer with GPU rendering');
    return [
      new ParticleFlowLayer({
        id: 'particle-flow',
        flowData: flowData || { u: new Float32Array(4), v: new Float32Array(4), width: 2, height: 2 },
        particleCount: Math.min(particleConfig.count, 65536), // Limit for initial test
        speedFactor: particleConfig.speedFactor,
        opacity: particleConfig.fadeOpacity,
        lineWidth: particleConfig.lineWidth,
        colorScheme: particleConfig.colorScheme,
        particleLifespan: 100,
        bounds: [-161.0, -22.0, -158.5, -20.5],
        updateTriggers: {
          flowData: [timeIndex],
        },
      }),
    ];
  }, [isActive, isReady, flowData, timeIndex, particleConfig]);

  if (!leafletMap || !isActive) {
    return null;
  }

  return (
    <DeckGL
      viewState={viewState}
      onViewStateChange={onViewStateChange}
      controller={false} // Leaflet handles all interaction
      layers={layers}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none', // Pass all events through to Leaflet
        zIndex: 1000, // Above Leaflet but below UI controls
      }}
      parameters={{
        // WebGL blend mode for smooth particles
        blend: true,
        blendFunc: ['SRC_ALPHA', 'ONE_MINUS_SRC_ALPHA'],
        blendEquation: 'FUNC_ADD',
        depthTest: false,
      }}
      // Debug mode (enable in development)
      _animate={true}
      _typedArrayManagerProps={{
        overAlloc: 1,
        poolSize: 0
      }}
    />
  );
}

export default DeckGLOverlay;
