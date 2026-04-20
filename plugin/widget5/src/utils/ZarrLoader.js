import { load } from '@loaders.gl/core';
import { ZarrLoader } from '@loaders.gl/zarr';

/**
 * ZarrLoader - Stream oceanographic flow data from Zarr stores
 * Phase 2: Load ocean currents (u, v velocities) for GPU particle advection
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
 *   │   ├── 0.0.0             # Chunks (time, lat, lon)
 *   │   ├── 0.0.1
 *   │   └── ...
 *   ├── v/                    # V velocity component (m/s)
 *   │   ├── 0.0.0
 *   │   └── ...
 *   ├── lon/                  # Longitude coordinates
 *   ├── lat/                  # Latitude coordinates
 *   ├── time/                 # Time coordinates
 *   └── .zattrs              # Global metadata
 */

export class OceanFlowZarrLoader {
  constructor(config = {}) {
    this.config = {
      zarrStoreUrl: config.zarrStoreUrl || '/data/ocean_flow.zarr',
      cacheSize: config.cacheSize || 20, // Cache 20 timesteps
      prefetchCount: config.prefetchCount || 3, // Prefetch 3 future timesteps
      bounds: config.bounds || {
        minLon: -161.0,
        maxLon: -158.5,
        minLat: -22.0,
        maxLat: -20.5,
      },
      ...config,
    };

    this.cache = new Map(); // timestep -> { u, v, lon, lat }
    this.loadingPromises = new Map(); // timestep -> Promise
    this.metadata = null;
  }

  /**
   * Initialize loader and fetch metadata
   */
  async initialize() {
    try {
      console.log('[ZarrLoader] Initializing from', this.config.zarrStoreUrl);
      
      // Load Zarr metadata (.zattrs, .zgroup, .zarray)
      const attrsUrl = `${this.config.zarrStoreUrl}/.zattrs`;
      const response = await fetch(attrsUrl);
      
      if (!response.ok) {
        throw new Error(`Failed to load Zarr metadata: ${response.status}`);
      }

      this.metadata = await response.json();
      console.log('[ZarrLoader] Metadata loaded:', this.metadata);

      // Load dimension coordinates (lon, lat, time)
      await this.loadCoordinates();

      return {
        success: true,
        metadata: this.metadata,
        timeSteps: this.coordinates?.time?.length || 0,
      };
    } catch (error) {
      console.error('[ZarrLoader] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Load coordinate arrays (lon, lat, time)
   */
  async loadCoordinates() {
    try {
      const lonData = await this.loadVariable('lon');
      const latData = await this.loadVariable('lat');
      const timeData = await this.loadVariable('time');

      this.coordinates = {
        lon: lonData,
        lat: latData,
        time: timeData,
      };

      console.log('[ZarrLoader] Coordinates loaded:', {
        lonRange: [Math.min(...lonData), Math.max(...lonData)],
        latRange: [Math.min(...latData), Math.max(...latData)],
        timeSteps: timeData.length,
      });

      return this.coordinates;
    } catch (error) {
      console.error('[ZarrLoader] Failed to load coordinates:', error);
      throw error;
    }
  }

  /**
   * Load a Zarr variable (u, v, lon, lat, time)
   */
  async loadVariable(variableName) {
    try {
      const url = `${this.config.zarrStoreUrl}/${variableName}`;
      
      // Load using @loaders.gl/zarr
      const data = await load(url, ZarrLoader);
      
      return data;
    } catch (error) {
      console.error(`[ZarrLoader] Failed to load variable ${variableName}:`, error);
      
      // Fallback: try manual chunk loading
      return this.loadVariableManual(variableName);
    }
  }

  /**
   * Manual chunk loading for Zarr arrays
   * Used as fallback when @loaders.gl/zarr fails
   */
  async loadVariableManual(variableName) {
    const metaUrl = `${this.config.zarrStoreUrl}/${variableName}/.zarray`;
    const response = await fetch(metaUrl);
    
    if (!response.ok) {
      throw new Error(`Failed to load ${variableName} metadata`);
    }

    const meta = await response.json();
    console.log(`[ZarrLoader] ${variableName} metadata:`, meta);

    // For 1D coordinate arrays, load chunk 0
    if (meta.shape.length === 1) {
      const chunkUrl = `${this.config.zarrStoreUrl}/${variableName}/0`;
      const chunkResponse = await fetch(chunkUrl);
      
      if (!chunkResponse.ok) {
        throw new Error(`Failed to load ${variableName} chunk`);
      }

      const buffer = await chunkResponse.arrayBuffer();
      
      // Decompress if needed (gzip, zstd)
      const decompressed = await this.decompress(buffer, meta.compressor);
      
      // Convert to typed array based on dtype
      return this.bufferToTypedArray(decompressed, meta.dtype);
    }

    // For multi-dimensional arrays (u, v), we need timestep parameter
    throw new Error(`Multi-dimensional loading requires timestep parameter`);
  }

  /**
   * Decompress chunk data
   */
  async decompress(buffer, compressor) {
    if (!compressor || compressor === null) {
      return buffer;
    }

    // TODO: Implement decompression based on compressor.id
    // Common formats: gzip, zstd, blosc
    console.warn('[ZarrLoader] Decompression not yet implemented for', compressor);
    return buffer;
  }

  /**
   * Convert buffer to typed array based on dtype
   */
  bufferToTypedArray(buffer, dtype) {
    // Note: DataView could be used for endianness conversion if needed
    // const view = new DataView(buffer);
    
    switch (dtype) {
      case '<f4': // Little-endian float32
      case '>f4': // Big-endian float32
        return new Float32Array(buffer);
      case '<f8': // Little-endian float64
      case '>f8': // Big-endian float64
        return new Float64Array(buffer);
      case '<i4': // Little-endian int32
        return new Int32Array(buffer);
      default:
        console.warn('[ZarrLoader] Unknown dtype:', dtype);
        return new Float32Array(buffer);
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
   * Internal method to load timestep data
   */
  async _loadTimestepData(timeIndex) {
    console.log(`[ZarrLoader] Loading timestep ${timeIndex}`);

    try {
      // Load u and v velocity components for this timestep
      // Format: u[timeIndex, :, :] and v[timeIndex, :, :]
      const [uData, vData] = await Promise.all([
        this.loadTimestepVariable('u', timeIndex),
        this.loadTimestepVariable('v', timeIndex),
      ]);

      return {
        u: uData,
        v: vData,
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
   * Load a specific variable at a timestep
   */
  async loadTimestepVariable(_variableName, _timeIndex) {
    // TODO: Implement timestep-specific chunk loading
    // For now, return placeholder
    console.warn(`[ZarrLoader] loadTimestepVariable not fully implemented yet`);
    
    // Return dummy data for development
    const gridSize = 50;
    const data = new Float32Array(gridSize * gridSize);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1; // Random values between -1 and 1
    }
    return data;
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
