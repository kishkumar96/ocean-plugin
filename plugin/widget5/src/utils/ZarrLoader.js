import * as zarr from 'zarr';

/**
 * OceanFlowZarrLoader - Stream oceanographic flow data from Zarr stores
 * Phase 2: Load ocean currents (u, v velocities) for GPU particle advection
 * 
 * Uses zarr.js for browser-based HTTP access to Zarr stores
 * Same approach as proven deckgl experiment (index_zarr.html)
 * 
 * Zarr Format Benefits:
 * - Chunked storage for streaming large datasets
 * - HTTP range requests for efficient partial loading
 * - Compression (gzip, zstd) for reduced bandwidth
 * - Multidimensional arrays with metadata
 * 
 * Expected Data Structure:
 * zarr_store/
 *   ├── u/                    # U velocity component (m/s)
 *   │   ├── 0.0               # Chunks (time.node) for timestep 0
 *   │   ├── 1.0               # Timestep 1
 *   │   └── ...
 *   ├── v/                    # V velocity component (m/s)
 *   │   ├── 0.0
 *   │   └── ...
 *   ├── lon/                  # Longitude coordinates (1D)
 *   ├── lat/                  # Latitude coordinates (1D)
 *   ├── .zattrs              # Global metadata
 *   └── .zgroup              # Group metadata
 */

export class OceanFlowZarrLoader {
  constructor(config = {}) {
    this.config = {
      zarrStoreUrl: config.zarrStoreUrl || '/data/ocean/flow.zarr',
      cacheSize: config.cacheSize || 20,
      prefetchCount: config.prefetchCount || 3,
      bounds: config.bounds || null,
    };
    
    this.cache = new Map();
    this.loadingPromises = new Map();
    this.metadata = null;
    this.coordinates = null;
    this.store = null;
    this.zarrArrays = {};
  }

  /**
   * Initialize loader by opening Zarr store and loading metadata
   */
  async initialize() {
    try {
      console.log('[ZarrLoader] Opening Zarr store:', this.config.zarrStoreUrl);
      
      // Create HTTP store (absolute URL required)
      const storeUrl = this.config.zarrStoreUrl.startsWith('http')
        ? this.config.zarrStoreUrl
        : new URL(this.config.zarrStoreUrl, window.location.href).href;
      
      this.store = new zarr.HTTPStore(storeUrl);
      
      // Open root group and read attributes
      const root = await zarr.openGroup(this.store, '', 'r');
      this.metadata = await root.attrs.asObject();
      
      // Open array handles for u, v, lon, lat
      const [lonArr, latArr] = await Promise.all([
        zarr.openArray({ store: this.store, path: 'lon', mode: 'r' }),
        zarr.openArray({ store: this.store, path: 'lat', mode: 'r' }),
      ]);
      
      this.zarrArrays.u = await zarr.openArray({ store: this.store, path: 'u', mode: 'r' });
      this.zarrArrays.v = await zarr.openArray({ store: this.store, path: 'v', mode: 'r' });
      
      // Load coordinate data
      const [lonSlice, latSlice] = await Promise.all([
        lonArr.get(null),
        latArr.get(null)
      ]);
      
      this.coordinates = {
        lon: lonSlice.data, // Float32Array
        lat: latSlice.data, // Float32Array
      };
      
      console.log('[ZarrLoader] Initialized successfully:', {
        lon: this.coordinates.lon.length,
        lat: this.coordinates.lat.length,
        metadata: this.metadata,
      });
      
      return {
        success: true,
        metadata: this.metadata,
        timeSteps: this.metadata?.times?.length || 0,
      };
    } catch (error) {
      console.error('[ZarrLoader] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Load flow field for a specific timestep
   * Returns { u, v, lon, lat, bounds }
   */
  async loadTimestep(timeIndex) {
    // Check cache first
    if (this.cache.has(timeIndex)) {
      console.log(`[ZarrLoader] Cache hit for timestep ${timeIndex}`);
      return this.cache.get(timeIndex);
    }

    // Check if already loading
    if (this.loadingPromises.has(timeIndex)) {
      console.log(`[ZarrLoader] Waiting for in-progress load of timestep ${timeIndex}`);
      return this.loadingPromises.get(timeIndex);
    }

    // Start loading
    const loadPromise = this._loadTimestepData(timeIndex);
    this.loadingPromises.set(timeIndex, loadPromise);

    try {
      const data = await loadPromise;
      
      // Cache the result
      this.cache.set(timeIndex, data);
      
      // Evict old entries if cache is too large
      if (this.cache.size > this.config.cacheSize) {
        const firstKey = this.cache.keys().next().value;
        this.cache.delete(firstKey);
      }

      // Prefetch future timesteps
      this.prefetchTimesteps(timeIndex);

      return data;
    } finally {
      this.loadingPromises.delete(timeIndex);
    }
  }

  /**
   * Internal method to load timestep data using zarr.js
   */
  async _loadTimestepData(timeIndex) {
    console.log(`[ZarrLoader] Loading timestep ${timeIndex}`);

    try {
      // Load u and v velocity components for this timestep
      // Using zarr.js: array.get([timeIndex, null]) fetches one timestep, all spatial points
      const [uSlice, vSlice] = await Promise.all([
        this.zarrArrays.u.get([timeIndex, null]),
        this.zarrArrays.v.get([timeIndex, null]),
      ]);

      return {
        u: uSlice.data, // Float32Array
        v: vSlice.data, // Float32Array
        lon: this.coordinates.lon,
        lat: this.coordinates.lat,
        timeIndex,
        bounds: this.config.bounds,
      };
    } catch (error) {
      console.error(`[ZarrLoader] Failed to load timestep ${timeIndex}:`, error);
      throw error;
    }
  }

  /**
   * Prefetch future timesteps for smooth playback
   */
  prefetchTimesteps(currentTimeIndex) {
    for (let i = 1; i <= this.config.prefetchCount; i++) {
      const futureIndex = currentTimeIndex + i;
      if (!this.cache.has(futureIndex) && !this.loadingPromises.has(futureIndex)) {
        // Start loading in background (don't await)
        this.loadTimestep(futureIndex).catch(err => {
          console.warn(`[ZarrLoader] Prefetch failed for timestep ${futureIndex}:`, err);
        });
      }
    }
  }

  /**
   * Clear cache and reset
   */
  clear() {
    this.cache.clear();
    this.loadingPromises.clear();
    console.log('[ZarrLoader] Cache cleared');
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return {
      cachedTimesteps: Array.from(this.cache.keys()).sort((a, b) => a - b),
      cacheSize: this.cache.size,
      maxCacheSize: this.config.cacheSize,
      loadingCount: this.loadingPromises.size,
    };
  }
}

export default OceanFlowZarrLoader;
