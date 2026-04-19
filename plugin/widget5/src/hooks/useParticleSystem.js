import { useState, useEffect, useCallback, useRef } from 'react';
import VISUALIZATION_CONFIG from '../config/visualizationConfig';

/**
 * Manage particle system state and lifecycle
 * Phase 1: Simplified data preparation
 * Phase 2: Will handle GPU textures and particle state
 * 
 * @param {Object} flowData - Flow field data { u, v, lon, lat }
 * @param {number} timeIndex - Current timestep index
 * @returns {Object} Particle system state and controls
 */
export const useParticleSystem = (flowData, timeIndex) => {
  const [particleConfig, setParticleConfig] = useState({
    count: VISUALIZATION_CONFIG.getOptimalParticleCount(),
    speedFactor: VISUALIZATION_CONFIG.particles.speedFactor,
    fadeOpacity: VISUALIZATION_CONFIG.particles.fadeOpacity,
    lineWidth: VISUALIZATION_CONFIG.particles.lineWidth,
    colorScheme: VISUALIZATION_CONFIG.particles.colorScheme,
  });

  const [isReady, setIsReady] = useState(false);
  const animationFrameRef = useRef(null);
  const lastUpdateTimeRef = useRef(Date.now());

  /**
   * Process flow data into format suitable for deck.gl
   * For Phase 1, this prepares the data structure
   * Phase 2 will convert to GPU textures
   */
  const processFlowData = useCallback((data) => {
    if (!data) return null;

    // TODO Phase 2: Convert to GPU textures for particle advection
    // For now, just validate and return the data structure
    return {
      hasData: !!(data.u && data.v),
      vectorCount: data.u?.length || 0,
      bounds: data.bounds || null,
      processed: true,
    };
  }, []);

  /**
   * Reset particles (respawn all at random locations)
   */
  const resetParticles = useCallback(() => {
    console.log('[ParticleSystem] Resetting particles');
    setIsReady(false);
    
    // Small delay to allow cleanup
    setTimeout(() => {
      setIsReady(true);
    }, 100);
  }, []);

  /**
   * Update particle count (for adaptive LOD)
   */
  const updateParticleCount = useCallback((newCount) => {
    const clampedCount = Math.max(
      VISUALIZATION_CONFIG.performance.minParticles,
      Math.min(VISUALIZATION_CONFIG.performance.maxParticles, newCount)
    );
    
    setParticleConfig((prev) => ({
      ...prev,
      count: clampedCount,
    }));
  }, []);

  /**
   * Update visualization parameters
   */
  const updateConfig = useCallback((updates) => {
    setParticleConfig((prev) => ({
      ...prev,
      ...updates,
    }));
  }, []);

  /**
   * Animation loop for particle updates
   * Phase 1: Basic setup
   * Phase 2: Will drive GPU compute shaders
   */
  const updateParticles = useCallback(() => {
    if (!isReady) return;

    const now = Date.now();
    // const deltaTime = now - lastUpdateTimeRef.current; // Phase 2: will be used for GPU compute
    lastUpdateTimeRef.current = now;

    // TODO Phase 2: Trigger GPU particle update
    // For now, just maintain animation frame
    animationFrameRef.current = requestAnimationFrame(updateParticles);
  }, [isReady]);

  /**
   * Initialize particle system when data is available
   */
  useEffect(() => {
    if (!flowData) {
      setIsReady(false);
      return;
    }

    const processed = processFlowData(flowData);
    if (processed?.hasData) {
      console.log('[ParticleSystem] Flow data ready:', processed.vectorCount, 'vectors');
      setIsReady(true);
    }
  }, [flowData, processFlowData]);

  /**
   * Handle timestep changes
   */
  useEffect(() => {
    if (isReady) {
      console.log('[ParticleSystem] Timestep changed to:', timeIndex);
      // Particle system will smoothly transition via GPU interpolation
      // No need to reset unless data structure changes
    }
  }, [timeIndex, isReady]);

  /**
   * Start/stop animation loop
   */
  useEffect(() => {
    if (isReady && VISUALIZATION_CONFIG.features.enableParticles) {
      animationFrameRef.current = requestAnimationFrame(updateParticles);
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, [isReady, updateParticles]);

  return {
    isReady,
    particleConfig,
    updateParticleCount,
    updateConfig,
    resetParticles,
    // Phase 2: Will expose GPU textures
    particleTextures: null,
  };
};

export default useParticleSystem;
