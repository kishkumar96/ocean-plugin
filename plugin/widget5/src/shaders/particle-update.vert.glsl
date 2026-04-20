// Particle Update Vertex Shader
// Phase 2: GPU-accelerated particle advection using Runge-Kutta 4th order integration
// 
// This shader updates particle positions by integrating ocean velocity field
// Uses transform feedback to write results back to buffer

#version 300 es

precision highp float;

// Input attributes (current particle state)
in vec2 a_position;        // Current particle position (lon, lat)
in vec2 a_velocity;        // Current particle velocity (for trails)
in float a_age;            // Particle age (0.0 = just spawned, 1.0 = max age)
in float a_id;             // Particle ID (for random number generation)

// Output (next particle state) - written via transform feedback
out vec2 v_position;
out vec2 v_velocity;
out float v_age;
out float v_id;

// Uniforms
uniform sampler2D u_flowFieldU;       // U velocity component texture
uniform sampler2D u_flowFieldV;       // V velocity component texture
uniform vec4 u_bounds;                // Flow field bounds (minLon, minLat, maxLon, maxLat)
uniform float u_deltaTime;            // Time step (seconds)
uniform float u_speedFactor;          // Animation speed multiplier
uniform float u_maxAge;               // Maximum particle age before respawn
uniform float u_particleLifespan;     // Particle lifespan (in timesteps)
uniform vec2 u_flowFieldSize;         // Flow field texture dimensions
uniform float u_time;                 // Global time for random respawn

// Random number generator (based on particle ID and time)
float random(vec2 seed) {
    return fract(sin(dot(seed, vec2(12.9898, 78.233))) * 43758.5453);
}

// Sample flow field at geographic position
vec2 sampleFlowField(vec2 position) {
    // Convert geographic coordinates to texture coordinates [0, 1]
    vec2 texCoord = (position - u_bounds.xy) / (u_bounds.zw - u_bounds.xy);
    
    // Clamp to avoid sampling outside bounds
    texCoord = clamp(texCoord, 0.0, 1.0);
    
    // Sample velocity components
    float u = texture(u_flowFieldU, texCoord).r;
    float v = texture(u_flowFieldV, texCoord).r;
    
    return vec2(u, v);
}

// Runge-Kutta 4th order integration for accurate particle advection
vec2 rk4Integrate(vec2 position, float dt) {
    // RK4: y(t+dt) = y(t) + (k1 + 2*k2 + 2*k3 + k4) / 6
    // where k_i are velocity samples at different positions
    
    // k1 = velocity at current position
    vec2 k1 = sampleFlowField(position);
    
    // k2 = velocity at position + 0.5*dt*k1
    vec2 k2 = sampleFlowField(position + 0.5 * dt * k1);
    
    // k3 = velocity at position + 0.5*dt*k2
    vec2 k3 = sampleFlowField(position + 0.5 * dt * k2);
    
    // k4 = velocity at position + dt*k3
    vec2 k4 = sampleFlowField(position + dt * k3);
    
    // Weighted average
    vec2 velocity = (k1 + 2.0 * k2 + 2.0 * k3 + k4) / 6.0;
    
    // Scale by speed factor and time step
    return position + velocity * dt * u_speedFactor;
}

// Respawn particle at random position within bounds
vec2 respawnParticle(float particleId) {
    vec2 seed = vec2(particleId, u_time);
    float lon = u_bounds.x + random(seed) * (u_bounds.z - u_bounds.x);
    float lat = u_bounds.y + random(seed + vec2(1.0, 0.0)) * (u_bounds.w - u_bounds.y);
    return vec2(lon, lat);
}

void main() {
    // Increment particle age
    float newAge = a_age + u_deltaTime;
    
    // Check if particle needs respawning
    if (newAge > u_maxAge || 
        a_position.x < u_bounds.x || a_position.x > u_bounds.z ||
        a_position.y < u_bounds.y || a_position.y > u_bounds.w) {
        
        // Respawn at random position
        v_position = respawnParticle(a_id);
        v_velocity = sampleFlowField(v_position);
        v_age = 0.0;
        v_id = a_id;
        
    } else {
        // Update particle position using RK4 integration
        vec2 newPosition = rk4Integrate(a_position, u_deltaTime);
        vec2 newVelocity = sampleFlowField(newPosition);
        
        v_position = newPosition;
        v_velocity = newVelocity;
        v_age = newAge;
        v_id = a_id;
    }
    
    // Set gl_Position for transform feedback (not used for rendering)
    gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
    gl_PointSize = 1.0;
}
