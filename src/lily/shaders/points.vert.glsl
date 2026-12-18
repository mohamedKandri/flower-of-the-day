// Stipple dots: reveal from a scattered cloud, then breathe and shimmer.
uniform float uTime;
uniform float uReveal;
uniform float uPx;
uniform float uFlutter;
uniform float uDot;
uniform float uFogNear; // distance fog, used by the garden only (off while uFogFar is 0)
uniform float uFogFar;
uniform float uKeep;   // share of dots still shown (the garden dissolves a patch dot by dot)

attribute vec3 color;
attribute vec4 aRand; // xyz scatter direction, w arrival delay
attribute float aSize;
attribute float aU;   // position along a petal (0 base .. 1 tip)

varying vec3 vColor;

void main() {
  float k = smoothstep(0.0, 1.0, clamp(uReveal * 1.7 - aRand.w * 0.7, 0.0, 1.0));
  float ph = aRand.w * 37.0;

  vec3 p = position;
  // petals flutter more towards their tips
  p += normal * sin(uTime * 0.9 + ph * 0.05 + aU * 3.0) * 0.025 * aU * aU * uFlutter;
  // living grain: each dot trembles a tiny bit
  p += aRand.xyz * 0.0012 * sin(uTime * 1.7 + ph);
  p = mix(position + aRand.xyz * 1.4, p, k);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  if (fract(aRand.w * 37.0 + aRand.x * 11.0) > uKeep) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = max(1.0, aSize * uDot * uPx / -mv.z * mix(1.8, 1.0, k));
  float fog = uFogFar > 0.0 ? 1.0 - 0.82 * smoothstep(uFogNear, uFogFar, -mv.z) : 1.0;
  vColor = color * (0.92 + 0.08 * sin(uTime * 1.3 + ph)) * fog;
}
