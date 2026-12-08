import * as THREE from 'three';
import pointsVert from './shaders/points.vert.glsl?raw';
import pointsFrag from './shaders/points.frag.glsl?raw';
import linesVert from './shaders/lines.vert.glsl?raw';
import linesFrag from './shaders/lines.frag.glsl?raw';

/** Time, reveal progress and pixel scale, shared by every material. */
export function createSharedUniforms() {
  return {
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uPx: { value: 500 },
    uDot: { value: 1 },
  };
}

export function createPointsMaterial(shared, flutter = 1) {
  return new THREE.ShaderMaterial({
    vertexShader: pointsVert,
    fragmentShader: pointsFrag,
    uniforms: { ...shared, uFlutter: { value: flutter } },
  });
}

export function createLinesMaterial(shared, { sway = 0, slide = 0 } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: linesVert,
    fragmentShader: linesFrag,
    uniforms: { ...shared, uSway: { value: sway }, uSlide: { value: slide } },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}
