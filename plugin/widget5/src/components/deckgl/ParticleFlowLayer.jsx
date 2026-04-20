import { Layer } from '@deck.gl/core';
import { Model, Geometry } from '@luma.gl/engine';
import GL from '@luma.gl/constants';

/**
 * ParticleFlowLayer - GPU-Accelerated Ocean Current Visualization
 * Phase 2: Custom deck.gl layer for particle advection
 * 
 * Architecture:
 * - Ping-pong rendering: Two framebuffers alternate as read/write targets
 * - Transform feedback: GPU computes new particle positions
 * - Runge-Kutta 4th order: Accurate velocity field integration
 * - Texture-based flow field: U/V velocities stored in GPU textures
 * 
 * Render Pipeline:
 * 1. Update Pass: Compute shader updates particle positions
 * 2. Render Pass: Vertex shader draws particle trails
 * 3. Fade Pass: Apply motion blur to previous frame
 * 
 * Props:
 * - flowData: { u, v, lon, lat } - Velocity field data
 * - particleCount: Number of particles to simulate
 * - speedFactor: Animation speed multiplier
 * - fadeOpacity: Trail fade rate (0.95-0.99)
 * - colorScheme: Color palette name
 * - bounds: { minLon, maxLon, minLat, maxLat }
 */

const defaultProps = {
  flowData: { type: 'object', value: null },
  particleCount: { type: 'number', value: 65536, min: 1024, max: 262144 },
  speedFactor: { type: 'number', value: 5.0, min: 0.1, max: 20.0 },
  fadeOpacity: { type: 'number', value: 0.98, min: 0.9, max: 0.99 },
  lineWidth: { type: 'number', value: 2.0, min: 0.5, max: 5.0 },
  colorScheme: { type: 'string', value: 'viridis' },
  bounds: {
    type: 'object',
    value: {
      minLon: -161.0,
      maxLon: -158.5,
      minLat: -22.0,
      maxLat: -20.5,
    },
  },
  timeIndex: { type: 'number', value: 0 },
};

export class ParticleFlowLayer extends Layer {
  getShaders() {
    return {
      vs: vertexShaderSource,
      fs: fragmentShaderSource,
      modules: [], // Can add deck.gl shader modules if needed
    };
  }

  initializeState() {
    const { gl } = this.context;
    const { particleCount } = this.props;

    // Initialize particle positions (random within bounds)
    const particleData = this.createInitialParticles(particleCount);

    // Create textures for ping-pong rendering
    const textureSize = Math.ceil(Math.sqrt(particleCount));
    const particleTextures = {
      current: this.createParticleTexture(gl, textureSize, particleData),
      next: this.createParticleTexture(gl, textureSize, null),
    };

    // Create flow field texture
    const flowTexture = this.createFlowFieldTexture(gl);

    // Create geometry for particle rendering
    const geometry = new Geometry({
      drawMode: GL.POINTS,
      attributes: {
        // Particle index (0, 1, 2, ...)
        instanceIndex: new Float32Array(
          Array.from({ length: particleCount }, (_, i) => i)
        ),
      },
      vertexCount: particleCount,
    });

    // Create update model (computes new positions)
    const updateModel = new Model(gl, {
      id: `${this.props.id}-update`,
      vs: particleUpdateVertexShader,
      fs: particleUpdateFragmentShader,
      geometry,
      isInstanced: false,
    });

    // Create render model (draws particles)
    const renderModel = new Model(gl, {
      id: `${this.props.id}-render`,
      ...this.getShaders(),
      geometry,
      isInstanced: false,
    });

    this.setState({
      textureSize,
      particleTextures,
      flowTexture,
      updateModel,
      renderModel,
      currentFrame: 0,
    });
  }

  createInitialParticles(count) {
    const { bounds } = this.props;
    const data = new Float32Array(count * 4); // RGBA per particle

    for (let i = 0; i < count; i++) {
      const idx = i * 4;
      // R, G = longitude, latitude
      data[idx + 0] = bounds.minLon + Math.random() * (bounds.maxLon - bounds.minLon);
      data[idx + 1] = bounds.minLat + Math.random() * (bounds.maxLat - bounds.minLat);
      // B = age (for fading old particles)
      data[idx + 2] = Math.random();
      // A = speed (computed from flow field)
      data[idx + 3] = 0.0;
    }

    return data;
  }

  createParticleTexture(gl, size, data) {
    const texture = gl.createTexture();
    gl.bindTexture(GL.TEXTURE_2D, texture);
    
    gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MIN_FILTER, GL.NEAREST);
    gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MAG_FILTER, GL.NEAREST);
    gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE);
    gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE);

    if (data) {
      gl.texImage2D(
        GL.TEXTURE_2D,
        0,
        GL.RGBA32F,
        size,
        size,
        0,
        GL.RGBA,
        GL.FLOAT,
        data
      );
    } else {
      gl.texImage2D(
        GL.TEXTURE_2D,
        0,
        GL.RGBA32F,
        size,
        size,
        0,
        GL.RGBA,
        GL.FLOAT,
        null
      );
    }

    return texture;
  }

  createFlowFieldTexture(gl) {
    const { flowData, bounds } = this.props;

    if (!flowData || !flowData.u || !flowData.v) {
      // Return empty texture if no flow data
      console.warn('[ParticleFlowLayer] No flow data, using zero velocity');
      const size = 64;
      const data = new Float32Array(size * size * 4);
      
      const texture = gl.createTexture();
      gl.bindTexture(GL.TEXTURE_2D, texture);
      gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MIN_FILTER, GL.LINEAR);
      gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MAG_FILTER, GL.LINEAR);
      gl.texImage2D(GL.TEXTURE_2D, 0, GL.RGBA32F, size, size, 0, GL.RGBA, GL.FLOAT, data);
      
      return texture;
    }

    // Convert flow data to texture
    // R = U velocity, G = V velocity, B = speed magnitude, A = unused
    const width = flowData.lon.length;
    const height = flowData.lat.length;
    const textureData = new Float32Array(width * height * 4);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const dataIdx = y * width + x;
        
        const u = flowData.u[dataIdx] || 0.0;
        const v = flowData.v[dataIdx] || 0.0;
        const speed = Math.sqrt(u * u + v * v);
        
        textureData[idx + 0] = u;
        textureData[idx + 1] = v;
        textureData[idx + 2] = speed;
        textureData[idx + 3] = 1.0;
      }
    }

    const texture = gl.createTexture();
    gl.bindTexture(GL.TEXTURE_2D, texture);
    gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MIN_FILTER, GL.LINEAR);
    gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MAG_FILTER, GL.LINEAR);
    gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE);
    gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE);
    gl.texImage2D(
      GL.TEXTURE_2D,
      0,
      GL.RGBA32F,
      width,
      height,
      0,
      GL.RGBA,
      GL.FLOAT,
      textureData
    );

    return texture;
  }

  updateState({ props, oldProps, changeFlags }) {
    // Update flow field texture when data changes
    if (props.flowData !== oldProps.flowData || props.timeIndex !== oldProps.timeIndex) {
      const { gl } = this.context;
      const newFlowTexture = this.createFlowFieldTexture(gl);
      
      // Clean up old texture
      if (this.state.flowTexture) {
        gl.deleteTexture(this.state.flowTexture);
      }
      
      this.setState({ flowTexture: newFlowTexture });
    }

    // Reinitialize if particle count changes
    if (props.particleCount !== oldProps.particleCount) {
      this.finalizeState();
      this.initializeState();
    }
  }

  draw({ uniforms }) {
    const { speedFactor, fadeOpacity, lineWidth, bounds } = this.props;
    const { updateModel, renderModel, particleTextures, flowTexture, currentFrame, textureSize } = this.state;

    // Uniforms for both shaders
    const sharedUniforms = {
      ...uniforms,
      u_particleTexture: particleTextures.current,
      u_flowTexture: flowTexture,
      u_textureSize: textureSize,
      u_speedFactor: speedFactor,
      u_fadeOpacity: fadeOpacity,
      u_lineWidth: lineWidth,
      u_bounds: [bounds.minLon, bounds.minLat, bounds.maxLon, bounds.maxLat],
      u_time: currentFrame * 0.016, // Assuming 60 FPS
    };

    // Step 1: Update particle positions (render to next texture)
    updateModel.draw({
      uniforms: sharedUniforms,
      framebuffer: particleTextures.next,
    });

    // Step 2: Render particles to screen
    renderModel.draw({
      uniforms: {
        ...sharedUniforms,
        u_particleTexture: particleTextures.next,
      },
    });

    // Step 3: Swap textures for ping-pong rendering
    const temp = particleTextures.current;
    particleTextures.current = particleTextures.next;
    particleTextures.next = temp;

    this.setState({
      particleTextures,
      currentFrame: currentFrame + 1,
    });
  }

  finalizeState() {
    const { gl } = this.context;
    const { particleTextures, flowTexture, updateModel, renderModel } = this.state;

    // Clean up WebGL resources
    if (particleTextures) {
      gl.deleteTexture(particleTextures.current);
      gl.deleteTexture(particleTextures.next);
    }
    if (flowTexture) {
      gl.deleteTexture(flowTexture);
    }
    if (updateModel) {
      updateModel.delete();
    }
    if (renderModel) {
      renderModel.delete();
    }
  }
}

ParticleFlowLayer.layerName = 'ParticleFlowLayer';
ParticleFlowLayer.defaultProps = defaultProps;

// ============================================================================
// GLSL Shaders
// ============================================================================

/**
 * Particle Update Vertex Shader
 * Computes new particle positions using RK4 integration
 */
const particleUpdateVertexShader = `
#version 300 es
precision highp float;

in float instanceIndex;

uniform sampler2D u_particleTexture;
uniform sampler2D u_flowTexture;
uniform float u_textureSize;
uniform float u_speedFactor;
uniform vec4 u_bounds; // minLon, minLat, maxLon, maxLat
uniform float u_time;

out vec4 v_particleData;

// Sample velocity from flow field texture
vec2 sampleVelocity(vec2 position) {
  // Normalize position to texture coordinates [0, 1]
  vec2 texCoord = (position - u_bounds.xy) / (u_bounds.zw - u_bounds.xy);
  
  // Clamp to valid range
  texCoord = clamp(texCoord, 0.0, 1.0);
  
  // Sample flow texture (R=u, G=v)
  vec4 flow = texture(u_flowTexture, texCoord);
  return flow.rg;
}

// Runge-Kutta 4th order integration
vec2 rk4Step(vec2 position, float dt) {
  vec2 k1 = sampleVelocity(position);
  vec2 k2 = sampleVelocity(position + k1 * dt * 0.5);
  vec2 k3 = sampleVelocity(position + k2 * dt * 0.5);
  vec2 k4 = sampleVelocity(position + k3 * dt);
  
  return (k1 + 2.0 * k2 + 2.0 * k3 + k4) / 6.0;
}

void main() {
  // Get particle texture coordinate from instance index
  float row = floor(instanceIndex / u_textureSize);
  float col = mod(instanceIndex, u_textureSize);
  vec2 texCoord = (vec2(col, row) + 0.5) / u_textureSize;
  
  // Read current particle state
  vec4 particle = texture(u_particleTexture, texCoord);
  vec2 position = particle.rg; // lon, lat
  float age = particle.b;
  
  // Integrate velocity
  float dt = 0.016 * u_speedFactor; // Time step
  vec2 velocity = rk4Step(position, dt);
  vec2 newPosition = position + velocity * dt;
  
  // Check if particle is out of bounds or too old
  bool outOfBounds = 
    newPosition.x < u_bounds.x || newPosition.x > u_bounds.z ||
    newPosition.y < u_bounds.y || newPosition.y > u_bounds.w;
  
  age += 0.01;
  bool tooOld = age > 1.0;
  
  // Reset particle if out of bounds or too old
  if (outOfBounds || tooOld) {
    // Random respawn position
    float rand1 = fract(sin(dot(vec2(instanceIndex, u_time), vec2(12.9898, 78.233))) * 43758.5453);
    float rand2 = fract(sin(dot(vec2(instanceIndex + 1.0, u_time), vec2(12.9898, 78.233))) * 43758.5453);
    
    newPosition = vec2(
      mix(u_bounds.x, u_bounds.z, rand1),
      mix(u_bounds.y, u_bounds.w, rand2)
    );
    age = 0.0;
  }
  
  // Compute speed for coloring
  float speed = length(velocity);
  
  // Output new particle state
  v_particleData = vec4(newPosition, age, speed);
}
`;

/**
 * Particle Update Fragment Shader
 * Writes particle data to texture
 */
const particleUpdateFragmentShader = `
#version 300 es
precision highp float;

in vec4 v_particleData;
out vec4 fragColor;

void main() {
  fragColor = v_particleData;
}
`;

/**
 * Particle Render Vertex Shader
 * Positions particles on screen
 */
const vertexShaderSource = `
#version 300 es
precision highp float;

in float instanceIndex;

uniform sampler2D u_particleTexture;
uniform float u_textureSize;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform float u_lineWidth;

out float v_speed;
out float v_age;

void main() {
  // Get particle texture coordinate
  float row = floor(instanceIndex / u_textureSize);
  float col = mod(instanceIndex, u_textureSize);
  vec2 texCoord = (vec2(col, row) + 0.5) / u_textureSize;
  
  // Read particle data
  vec4 particle = texture(u_particleTexture, texCoord);
  vec2 position = particle.rg; // lon, lat
  float age = particle.b;
  float speed = particle.a;
  
  // Transform to clip space
  vec4 worldPos = vec4(position, 0.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
  gl_PointSize = u_lineWidth;
  
  v_speed = speed;
  v_age = age;
}
`;

/**
 * Particle Render Fragment Shader
 * Colors particles based on speed
 */
const fragmentShaderSource = `
#version 300 es
precision highp float;

in float v_speed;
in float v_age;

out vec4 fragColor;

// Viridis color scheme (default)
vec3 viridis(float t) {
  const vec3 c0 = vec3(0.267, 0.005, 0.329);
  const vec3 c1 = vec3(0.283, 0.141, 0.458);
  const vec3 c2 = vec3(0.254, 0.265, 0.530);
  const vec3 c3 = vec3(0.207, 0.372, 0.553);
  const vec3 c4 = vec3(0.164, 0.471, 0.558);
  const vec3 c5 = vec3(0.128, 0.567, 0.551);
  const vec3 c6 = vec3(0.135, 0.659, 0.518);
  const vec3 c7 = vec3(0.267, 0.749, 0.441);
  const vec3 c8 = vec3(0.478, 0.821, 0.318);
  const vec3 c9 = vec3(0.741, 0.873, 0.150);
  const vec3 c10 = vec3(0.993, 0.906, 0.144);
  
  t = clamp(t, 0.0, 1.0);
  float segment = t * 10.0;
  float frac = fract(segment);
  int index = int(floor(segment));
  
  if (index == 0) return mix(c0, c1, frac);
  if (index == 1) return mix(c1, c2, frac);
  if (index == 2) return mix(c2, c3, frac);
  if (index == 3) return mix(c3, c4, frac);
  if (index == 4) return mix(c4, c5, frac);
  if (index == 5) return mix(c5, c6, frac);
  if (index == 6) return mix(c6, c7, frac);
  if (index == 7) return mix(c7, c8, frac);
  if (index == 8) return mix(c8, c9, frac);
  return mix(c9, c10, frac);
}

void main() {
  // Normalize speed (assuming max speed ~1 m/s)
  float speedNorm = clamp(v_speed * 2.0, 0.0, 1.0);
  
  // Color based on speed
  vec3 color = viridis(speedNorm);
  
  // Fade based on age
  float alpha = 1.0 - v_age;
  alpha = alpha * 0.8; // Overall transparency
  
  fragColor = vec4(color, alpha);
}
`;

export default ParticleFlowLayer;
