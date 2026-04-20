import { Layer } from '@deck.gl/core';
import { Model, Geometry } from '@luma.gl/engine';
import { Texture2D, Transform } from '@luma.gl/webgl';
import particleUpdateVert from '../shaders/particle-update.vert.glsl';
import particleUpdateFrag from '../shaders/particle-update.frag.glsl';
import particleRenderVert from '../shaders/particle-render.vert.glsl';
import particleRenderFrag from '../shaders/particle-render.frag.glsl';
import { getColorFromScheme } from '../config/visualizationConfig';

/**
 * ParticleFlowLayer - GPU-accelerated ocean current visualization
 * Phase 2: Custom deck.gl layer with transform feedback particle advection
 * 
 * Features:
 * - GPU particle advection using Runge-Kutta 4th order integration
 * - Transform feedback for efficient position updates
 * - Velocity-based particle coloring
 * - Automatic particle respawning
 * - Adaptive particle density
 * 
 * Based on Cameron Beccario's earth.nullschool.net technique
 */

const defaultProps = {
  particleCount: { type: 'number', value: 65536, min: 1024, max: 131072 },
  particleLifespan: { type: 'number', value: 100, min: 10, max: 500 },
  speedFactor: { type: 'number', value: 5.0, min: 0.1, max: 20.0 },
  lineWidth: { type: 'number', value: 2.0, min: 0.5, max: 10.0 },
  opacity: { type: 'number', value: 0.8, min: 0.0, max: 1.0 },
  colorScheme: { type: 'string', value: 'viridis' },
  flowData: { type: 'object', value: null },
  bounds: { type: 'array', value: [-161.0, -22.0, -158.5, -20.5] }, // [minLon, minLat, maxLon, maxLat]
};

export default class ParticleFlowLayer extends Layer {
  getShaders() {
    return {
      update: {
        vs: particleUpdateVert,
        fs: particleUpdateFrag,
        varyings: ['v_position', 'v_velocity', 'v_age', 'v_id'],
      },
      render: {
        vs: particleRenderVert,
        fs: particleRenderFrag,
      },
    };
  }

  initializeState({ gl }) {
    console.log('[ParticleFlowLayer] Initializing GPU particle system');
    
    const { particleCount } = this.props;

    // Initialize particle buffers (ping-pong for transform feedback)
    const particleData = this._generateInitialParticles(particleCount);
    
    this.setState({
      particleData,
      currentBufferIndex: 0,
      time: 0,
      lastUpdateTime: performance.now(),
    });

    // Create models after state is set
    this._createModels(gl);
    
    // Create flow field textures
    this._updateFlowFieldTextures(gl);
  }

  /**
   * Generate initial random particle positions
   */
  _generateInitialParticles(count) {
    const [minLon, minLat, maxLon, maxLat] = this.props.bounds;
    
    const positions = new Float32Array(count * 2);    // x, y
    const velocities = new Float32Array(count * 2);   // u, v
    const ages = new Float32Array(count);             // age
    const ids = new Float32Array(count);              // particle ID

    for (let i = 0; i < count; i++) {
      // Random position within bounds
      positions[i * 2] = minLon + Math.random() * (maxLon - minLon);
      positions[i * 2 + 1] = minLat + Math.random() * (maxLat - minLat);
      
      // Initial velocity (will be updated from flow field)
      velocities[i * 2] = 0;
      velocities[i * 2 + 1] = 0;
      
      // Random age (for staggered respawning)
      ages[i] = Math.random() * this.props.particleLifespan;
      
      // Unique ID for random number generation
      ids[i] = i;
    }

    return { positions, velocities, ages, ids };
  }

  /**
   * Create transform feedback model for particle updates
   * and rendering model for drawing particles
   */
  _createModels(gl) {
    const { particleData } = this.state;
    const shaders = this.getShaders();

    // Particle geometry (just vertex indices)
    const geometry = new Geometry({
      drawMode: gl.POINTS,
      vertexCount: this.props.particleCount,
      attributes: {
        indices: new Uint32Array(Array.from({ length: this.props.particleCount }, (_, i) => i)),
      },
    });

    // Transform feedback model (updates particle positions)
    this.setState({
      updateModel: new Transform(gl, {
        vs: shaders.update.vs,
        varyings: shaders.update.varyings,
        bufferMode: gl.SEPARATE_ATTRIBS,
        sourceBuffers: {
          a_position: particleData.positions,
          a_velocity: particleData.velocities,
          a_age: particleData.ages,
          a_id: particleData.ids,
        },
        feedbackBuffers: {
          v_position: particleData.positions.length,
          v_velocity: particleData.velocities.length,
          v_age: particleData.ages.length,
          v_id: particleData.ids.length,
        },
      }),

      // Rendering model (draws particles)
      renderModel: new Model(gl, {
        id: `${this.props.id}-particle-render`,
        vs: shaders.render.vs,
        fs: shaders.render.fs,
        geometry,
        isInstanced: false,
      }),
    });
  }

  /**
   * Create GPU textures from flow field data
   */
  _updateFlowFieldTextures(gl) {
    const { flowData } = this.props;
    
    if (!flowData || !flowData.u || !flowData.v) {
      console.warn('[ParticleFlowLayer] No flow data available');
      return;
    }

    // Convert flow arrays to textures
    // Assuming flowData.u and flowData.v are 2D arrays [lat][lon]
    const width = flowData.lon?.length || 100;
    const height = flowData.lat?.length || 100;

    // Flatten and convert to Float32Array
    const uData = new Float32Array(width * height);
    const vData = new Float32Array(width * height);

    for (let i = 0; i < height; i++) {
      for (let j = 0; j < width; j++) {
        const idx = i * width + j;
        uData[idx] = flowData.u[i]?.[j] || 0.0;
        vData[idx] = flowData.v[i]?.[j] || 0.0;
      }
    }

    this.setState({
      flowFieldTextureU: new Texture2D(gl, {
        data: uData,
        width,
        height,
        format: gl.R32F,
        type: gl.FLOAT,
        mipmaps: false,
        parameters: {
          [gl.TEXTURE_MIN_FILTER]: gl.LINEAR,
          [gl.TEXTURE_MAG_FILTER]: gl.LINEAR,
          [gl.TEXTURE_WRAP_S]: gl.CLAMP_TO_EDGE,
          [gl.TEXTURE_WRAP_T]: gl.CLAMP_TO_EDGE,
        },
      }),
      flowFieldTextureV: new Texture2D(gl, {
        data: vData,
        width,
        height,
        format: gl.R32F,
        type: gl.FLOAT,
        mipmaps: false,
        parameters: {
          [gl.TEXTURE_MIN_FILTER]: gl.LINEAR,
          [gl.TEXTURE_MAG_FILTER]: gl.LINEAR,
          [gl.TEXTURE_WRAP_S]: gl.CLAMP_TO_EDGE,
          [gl.TEXTURE_WRAP_T]: gl.CLAMP_TO_EDGE,
        },
      }),
      flowFieldSize: [width, height],
    });
  }

  updateState({ props, oldProps, changeFlags }) {
    super.updateState({ props, oldProps, changeFlags });

    // Recreate particles if count changed
    if (props.particleCount !== oldProps.particleCount) {
      const particleData = this._generateInitialParticles(props.particleCount);
      this.setState({ particleData });
      this._createModels(this.context.gl);
    }

    // Update flow field textures if data changed
    if (props.flowData !== oldProps.flowData) {
      this._updateFlowFieldTextures(this.context.gl);
    }
  }

  draw({ uniforms }) {
    const { updateModel, renderModel, flowFieldTextureU, flowFieldTextureV, time } = this.state;
    const { speedFactor, particleLifespan, lineWidth, opacity, bounds, colorScheme } = this.props;

    if (!updateModel || !renderModel || !flowFieldTextureU || !flowFieldTextureV) {
      return;
    }

    // Calculate delta time
    const now = performance.now();
    const deltaTime = (now - this.state.lastUpdateTime) / 1000.0; // Convert to seconds
    this.setState({ lastUpdateTime: now, time: time + deltaTime });

    // Update particle positions using transform feedback
    updateModel.run({
      uniforms: {
        u_flowFieldU: flowFieldTextureU,
        u_flowFieldV: flowFieldTextureV,
        u_bounds: bounds,
        u_deltaTime: deltaTime,
        u_speedFactor: speedFactor,
        u_maxAge: particleLifespan,
        u_particleLifespan: particleLifespan,
        u_flowFieldSize: this.state.flowFieldSize || [100, 100],
        u_time: time,
      },
    });

    // Get color scheme colors
    const colors = [];
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const color = getColorFromScheme(colorScheme, t);
      colors.push(...color.map(c => c / 255)); // Normalize to [0, 1]
    }

    // Draw particles
    renderModel.setUniforms({
      ...uniforms,
      uPointSize: lineWidth * 2.0,
      uOpacity: opacity,
      uColorScheme: colors,
      uMinVelocity: 0.0,
      uMaxVelocity: 2.0, // TODO: Calculate from flow data
    });

    renderModel.draw();
  }

  finalizeState() {
    super.finalizeState();

    const { updateModel, renderModel, flowFieldTextureU, flowFieldTextureV } = this.state;

    if (updateModel) updateModel.delete();
    if (renderModel) renderModel.delete();
    if (flowFieldTextureU) flowFieldTextureU.delete();
    if (flowFieldTextureV) flowFieldTextureV.delete();
  }
}

ParticleFlowLayer.layerName = 'ParticleFlowLayer';
ParticleFlowLayer.defaultProps = defaultProps;
