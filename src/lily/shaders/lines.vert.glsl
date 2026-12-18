// Hairs on the tepal margins and the light streaks behind the bouquet.
uniform float uTime;
uniform float uReveal;
uniform float uSway;   // hair tips sway
uniform float uSlide;  // streaks drift sideways
uniform float uFogNear; // distance fog, used by the garden only (off while uFogFar is 0)
uniform float uFogFar;

attribute vec4 aColor;
attribute vec4 aRand;  // x phase, y delay
attribute float aTip;

varying vec4 vColor;

void main() {
  float k = smoothstep(0.0, 1.0, clamp(uReveal * 1.7 - aRand.y * 0.7, 0.0, 1.0));
  float ph = aRand.x * 6.2831;
  vec3 p = position;
  p += vec3(sin(uTime * 1.6 + ph), cos(uTime * 1.2 + ph * 1.3), sin(uTime * 0.9 + ph)) * 0.01 * aTip * uSway;
  p.x += sin(uTime * 0.21 + ph) * uSlide;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float flicker = mix(1.0, 0.65 + 0.35 * sin(uTime * 0.8 + ph * 3.0), step(0.001, uSlide));
  float fog = uFogFar > 0.0 ? 1.0 - 0.82 * smoothstep(uFogNear, uFogFar, -mv.z) : 1.0;
  vColor = vec4(aColor.rgb, aColor.a * k * flicker * fog);
}
