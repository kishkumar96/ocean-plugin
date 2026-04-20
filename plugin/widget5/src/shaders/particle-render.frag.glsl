// Particle Rendering Fragment Shader
// Phase 2: Render particles as smooth circles with velocity-based coloring
//
// This shader creates smooth circular particles with anti-aliasing

#version 300 es

precision highp float;

// Input from vertex shader
in vec4 v_color;
in float v_alpha;

// Output
out vec4 fragColor;

void main() {
    // Calculate distance from center of point
    vec2 coord = gl_PointCoord - vec2(0.5, 0.5);
    float dist = length(coord);
    
    // Create smooth circle with anti-aliasing
    float radius = 0.5;
    float edgeSmooth = 0.05;
    float alpha = 1.0 - smoothstep(radius - edgeSmooth, radius, dist);
    
    // Discard fragments outside circle
    if (alpha < 0.01) {
        discard;
    }
    
    // Apply age-based fade and global opacity
    fragColor = vec4(v_color.rgb, v_color.a * alpha * v_alpha);
}
