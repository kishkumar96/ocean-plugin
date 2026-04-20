// Particle Rendering Vertex Shader
// Phase 2: Render particles as points with color-coded velocity magnitude
//
// This shader transforms particle positions to screen space and prepares
// attributes for fragment shader (color, size, etc.)

#version 300 es

precision highp float;

// Input attributes (from particle buffer)
in vec2 a_position;        // Particle position (lon, lat)
in vec2 a_velocity;        // Particle velocity (u, v) in m/s
in float a_age;            // Particle age (0.0 to 1.0)

// Uniforms (from deck.gl)
uniform mat4 uProjectionMatrix;
uniform mat4 uModelMatrix;
uniform mat4 uViewMatrix;
uniform float uPointSize;
uniform float uOpacity;
uniform vec3 uColorScheme[10];   // Color ramp for velocity magnitude
uniform float uMinVelocity;
uniform float uMaxVelocity;

// Output to fragment shader
out vec4 v_color;
out float v_alpha;

// Calculate velocity magnitude
float velocityMagnitude(vec2 vel) {
    return length(vel);
}

// Map velocity magnitude to color
vec3 getColorFromVelocity(float speed) {
    // Normalize speed to [0, 1]
    float t = clamp((speed - uMinVelocity) / (uMaxVelocity - uMinVelocity), 0.0, 1.0);
    
    // Interpolate through color scheme
    float scaledT = t * float(10 - 1);  // Scale to array size
    int index = int(floor(scaledT));
    float frac = fract(scaledT);
    
    index = clamp(index, 0, 8);  // Ensure valid array access
    
    vec3 color1 = uColorScheme[index];
    vec3 color2 = uColorScheme[index + 1];
    
    return mix(color1, color2, frac);
}

void main() {
    // Calculate velocity magnitude
    float speed = velocityMagnitude(a_velocity);
    
    // Get color based on velocity
    vec3 color = getColorFromVelocity(speed);
    
    // Fade based on age (older particles fade out)
    float ageFade = 1.0 - (a_age * 0.3);  // Fade to 70% at max age
    
    // Output color with opacity
    v_color = vec4(color, 1.0);
    v_alpha = uOpacity * ageFade;
    
    // Transform position to screen space
    // Convert lon/lat to Web Mercator projection (handled by deck.gl)
    vec3 position_commonspace = vec3(a_position, 0.0);
    gl_Position = uProjectionMatrix * uViewMatrix * uModelMatrix * vec4(position_commonspace, 1.0);
    
    // Set point size (with depth attenuation)
    gl_PointSize = uPointSize;
}
