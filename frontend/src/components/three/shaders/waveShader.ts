// Wave shader for frequency visualization
// Vertex shader: sine wave animation driven by time uniform
// Fragment shader: smooth color gradient

export const waveVertexShader = `
  uniform float time;
  uniform float amplitude;
  varying vec2 vUv;
  varying float vElevation;

  void main() {
    vUv = uv;

    // Sine wave animation
    vec3 pos = position;
    float elevation = sin(pos.x * 3.0 + time) * amplitude;
    elevation += sin(pos.y * 2.0 + time * 0.5) * amplitude * 0.5;
    pos.z += elevation;

    vElevation = elevation;

    vec4 modelPosition = modelMatrix * vec4(pos, 1.0);
    vec4 viewPosition = viewMatrix * modelPosition;
    vec4 projectedPosition = projectionMatrix * viewPosition;

    gl_Position = projectedPosition;
  }
`;

export const waveFragmentShader = `
  uniform vec3 colorStart;
  uniform vec3 colorEnd;
  varying vec2 vUv;
  varying float vElevation;

  void main() {
    // Smooth color gradient based on elevation
    float mixStrength = (vElevation + 0.5) * 0.5;
    mixStrength = clamp(mixStrength, 0.0, 1.0);

    vec3 color = mix(colorStart, colorEnd, mixStrength);

    gl_FragColor = vec4(color, 1.0);
  }
`;
