// Particle Update Fragment Shader (not used with transform feedback)
// Phase 2: This shader is required but not actually used
// Transform feedback writes directly to buffer, bypassing fragment shader

#version 300 es

precision highp float;

out vec4 fragColor;

void main() {
    // Discard all fragments - we're using transform feedback
    discard;
}
