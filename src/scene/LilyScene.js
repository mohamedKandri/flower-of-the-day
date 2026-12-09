import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createSharedUniforms } from '../lily/materials.js';
import { cameraDrift, reveal } from '../lily/animation.js';

/**
 * Owns renderer, camera, post-processing, resize handling and the frame loop.
 */
export class LilyScene {
  constructor(container, BouquetClass) {
    this.container = container;
    this.isCoarse = window.matchMedia('(pointer: coarse)').matches;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isCoarse ? 1.5 : 2));
    renderer.setClearColor(0x000000, 1);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

    this.shared = createSharedUniforms();
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    const quality = this.isCoarse || small ? 0.55 : 1;
    this.bouquet = new BouquetClass(this.shared, { quality });
    // fewer dots on small screens: make each one bigger so the surface stays closed
    this.shared.uDot.value = 1 / Math.sqrt(quality);
    this.bouquet.motion = this.reducedMotion ? 0.25 : 1;
    this.scene.add(this.bouquet.root);
    this.bounds = this.bouquet.bounds.clone();

    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.32, 0.25, 0.72);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.clock = new THREE.Clock();
    this.lookAt = new THREE.Vector3();
    this.basePos = new THREE.Vector3();

    this.onResize = this.onResize.bind(this);
    this.frame = this.frame.bind(this);
    window.addEventListener('resize', this.onResize);
    this.resizeObserver = new ResizeObserver(this.onResize);
    this.resizeObserver.observe(container);
    this.onResize();
  }

  onResize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const size = this.bounds.getSize(new THREE.Vector3());
    const center = this.bounds.getCenter(new THREE.Vector3());
    const portrait = aspect < 1;
    // the bouquet fills the upper part of the screen; the caption sits underneath
    const fillH = portrait ? 0.76 : 0.8;
    const top = portrait ? 0.05 : 0.04;
    const dW = size.x / ((portrait ? 0.74 : 0.9) * 2 * tanHalf * aspect);
    const dH = size.y / (fillH * 2 * tanHalf);
    const distance = Math.max(dW, dH) + size.z * 0.5;
    const viewH = 2 * tanHalf * (distance - size.z * 0.5);
    const occupied = size.y / viewH; // share of the screen height the bouquet really takes
    const shift = (0.5 - (top + fillH - occupied / 2)) * viewH;
    // near flowers look larger in perspective and lean right, so nudge the view on narrow screens
    const nudgeX = portrait ? size.x * (this.bouquet.viewNudgeX ?? 0.06) : 0;
    this.lookAt.set(center.x + nudgeX, center.y - shift, center.z);
    this.basePos.set(center.x + nudgeX, center.y - shift, center.z + distance);

    // pixels per world unit at distance 1 (for dot sizes)
    const buffer = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.shared.uPx.value = buffer.y / (2 * tanHalf);
  }

  start() {
    this.clock.start();
    this.raf = requestAnimationFrame(this.frame);
  }

  frame() {
    this.raf = requestAnimationFrame(this.frame);
    const t = this.clock.getElapsedTime();
    this.bouquet.update(t);
    this.shared.uTime.value = t;
    this.shared.uReveal.value = this.reducedMotion ? 1 : reveal(t);

    const d = cameraDrift(t, this.bouquet.motion);
    this.camera.position.set(this.basePos.x + d.x, this.basePos.y + d.y, this.basePos.z);
    this.camera.lookAt(this.lookAt);
    this.composer.render();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.resizeObserver.disconnect();
    this.bouquet.dispose();
    this.composer.passes.forEach((p) => p.dispose && p.dispose());
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
