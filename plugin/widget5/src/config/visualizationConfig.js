/**
 * Configuration for deck.gl GPU visualizations
 * Controls particle systems, performance settings, and feature flags
 */

export const VISUALIZATION_CONFIG = {
  // Feature flags
  features: {
    enableParticles: true,           // Master switch for particle system
    enableWMS: true,                  // Keep WMS layers (for backwards compatibility)
    enableVectorField: false,         // Arrow field visualization (future)
    enableHeatmap: false,             // GPU-based heatmap (future)
  },

  // Particle system settings
  particles: {
    count: 65536,                     // Default particle count (64k)
    countMobile: 16384,               // Reduced for mobile (16k)
    speedFactor: 5.0,                 // Animation speed multiplier
    fadeOpacity: 0.98,                // Trail fade (0.98 = long trails)
    lineWidth: 2.0,                   // Particle trail width (pixels)
    dropRate: 0.003,                  // Probability of respawn per frame
    colorScheme: 'viridis',           // Color palette: viridis, magma, plasma, turbo
    maxAge: 100,                      // Maximum particle lifetime (frames)
  },

  // Performance optimization
  performance: {
    targetFPS: 30,                    // Target framerate
    enableAdaptiveLOD: true,          // Dynamically adjust particle count
    minParticles: 8192,               // Minimum particle count (8k)
    maxParticles: 262144,             // Maximum particle count (256k)
    lodSampleWindow: 60,              // Frames to average for FPS calculation
    lodAdjustThreshold: 30,           // Frames before adjusting LOD
  },

  // Visual effects
  effects: {
    bloom: 0.5,                       // Bloom intensity (0-2)
    motionBlur: 0.2,                  // Motion blur amount (0-1)
    depthFade: true,                  // Fade particles at distance
    antialiasing: true,               // MSAA (WebGL2 only)
  },

  // Data streaming
  data: {
    cacheSize: 20,                    // Number of timesteps to cache
    prefetchCount: 3,                 // Timesteps to prefetch ahead
    useZarr: false,                   // Use Zarr format (false = JSON for now)
  },

  // Device detection
  isMobile: () => {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent
    );
  },

  // WebGL capability detection
  detectWebGL2: () => {
    try {
      const canvas = document.createElement('canvas');
      return !!(canvas.getContext('webgl2'));
    } catch (e) {
      return false;
    }
  },

  // Get optimal particle count based on device
  getOptimalParticleCount: () => {
    const config = VISUALIZATION_CONFIG;
    if (config.isMobile()) {
      return config.particles.countMobile;
    }
    return config.particles.count;
  },
};

/**
 * Color schemes for particle visualization
 */
export const COLOR_SCHEMES = {
  viridis: [
    [68, 1, 84],
    [59, 82, 139],
    [33, 145, 140],
    [94, 201, 98],
    [253, 231, 37],
  ],
  magma: [
    [0, 0, 4],
    [40, 11, 84],
    [101, 21, 110],
    [159, 42, 99],
    [212, 72, 66],
    [245, 125, 21],
    [252, 253, 191],
  ],
  plasma: [
    [13, 8, 135],
    [84, 2, 163],
    [139, 10, 165],
    [185, 50, 137],
    [219, 92, 104],
    [244, 136, 73],
    [254, 188, 43],
    [240, 249, 33],
  ],
  turbo: [
    [48, 18, 59],
    [62, 74, 137],
    [68, 129, 188],
    [62, 181, 196],
    [78, 226, 174],
    [140, 249, 135],
    [214, 249, 89],
    [253, 224, 49],
    [253, 174, 36],
    [244, 117, 33],
    [186, 54, 40],
  ],
};

/**
 * Get color from scheme based on normalized value (0-1)
 */
export const getColorFromScheme = (scheme, t) => {
  const colors = COLOR_SCHEMES[scheme] || COLOR_SCHEMES.viridis;
  const idx = Math.min(Math.floor(t * (colors.length - 1)), colors.length - 2);
  const frac = (t * (colors.length - 1)) - idx;
  
  return colors[idx].map((c, i) => 
    Math.round(c + frac * (colors[idx + 1][i] - c))
  );
};

export default VISUALIZATION_CONFIG;
