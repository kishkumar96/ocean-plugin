import React, { useMemo, useEffect, useRef } from 'react';
import DeckGL from '@deck.gl/react';
import { ScatterplotLayer } from '@deck.gl/layers';
import { useDeckGLSync } from '../../hooks/useDeckGLSync';
import { useParticleSystem } from '../../hooks/useParticleSystem';
import { getColorFromScheme } from '../../config/visualizationConfig';
// import ParticleFlowLayer from '../../layers/ParticleFlowLayer';  // TODO: Enable when luma.gl is fixed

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

  /**
   * Generate sample particles for Phase 1 demo
   * Phase 2 will replace with GPU-based particle advection
   */
  const sampleParticles = useMemo(() => {
    if (!flowData || !isReady) return [];

    // Generate random particles within Cook Islands bounds
    const bounds = {
      minLon: -161.0,
      maxLon: -158.5,
      minLat: -22.0,
      maxLat: -20.5,
    };

    const particleCount = Math.min(particleConfig.count, 1000); // Limit for demo
    const particles = [];

    for (let i = 0; i < particleCount; i++) {
      const lon = bounds.minLon + Math.random() * (bounds.maxLon - bounds.minLon);
      const lat = bounds.minLat + Math.random() * (bounds.maxLat - bounds.minLat);
      const speed = Math.random(); // Normalized 0-1

      particles.push({
        position: [lon, lat],
        color: getColorFromScheme(particleConfig.colorScheme, speed),
        radius: particleConfig.lineWidth * 2,
      });
    }

    return particles;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flowData, isReady, particleConfig]); // timeIndex will be used in Phase 2

  /**
   * Build deck.gl layers
   * Phase 1: ScatterplotLayer demo (when flowData is null)
   * Phase 2: Custom ParticleFlowLayer with GPU compute (when flowData is available) - DISABLED until luma.gl fixed
   */
  const layers = useMemo(() => {
    if (!isActive || !isReady) {
      return [];
    }

    // Phase 2: COMMENTED OUT until luma.gl import issues are resolved
    // if (flowData && flowData.u && flowData.v) {
    //   console.log('[DeckGLOverlay] Using GPU ParticleFlowLayer with real data');
    //   return [
    //     new ParticleFlowLayer({
    //       id: 'particle-flow',
    //       flowData,
    //       particleCount: particleConfig.count,
    //       speedFactor: particleConfig.speedFactor,
    //       fadeOpacity: particleConfig.fadeOpacity,
    //       lineWidth: particleConfig.lineWidth,
    //       colorScheme: particleConfig.colorScheme,
    //       timeIndex,
    //       bounds: {
    //         minLon: -161.0,
    //         maxLon: -158.5,
    //         minLat: -22.0,
    //         maxLat: -20.5,
    //       },
    //       updateTriggers: {
    //         flowData: [timeIndex],
    //       },
    //     }),
    //   ];
    // }

    // Phase 1: Fall back to demo ScatterplotLayer with sample particles
    if (sampleParticles.length === 0) {
      return [];
    }

    console.log('[DeckGLOverlay] Using demo ScatterplotLayer with sample particles');
    return [
      new ScatterplotLayer({
        id: 'particle-demo',
        data: sampleParticles,
        pickable: false,
        opacity: 0.8,
        stroked: true,
        filled: true,
        radiusScale: 1,
        radiusMinPixels: 1,
        radiusMaxPixels: 5,
        lineWidthMinPixels: 1,
        getPosition: d => d.position,
        getRadius: d => d.radius,
        getFillColor: d => [...d.color, 200],
        getLineColor: [255, 255, 255, 100],
        updateTriggers: {
          getPosition: timeIndex,
          getFillColor: [timeIndex, particleConfig.colorScheme],
        },
      }),
    ];
  }, [isActive, isReady, flowData, sampleParticles, timeIndex, particleConfig]);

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
