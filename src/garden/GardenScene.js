import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createSharedUniforms } from '../lily/materials.js';
import { cameraDrift, reveal } from '../lily/animation.js';
import { Garden, PATCH_RADIUS } from './Garden.js';

const UP = new THREE.Vector3(0, 1, 0);
const BOUQUET_SCALE = 0.55; // the full bouquet, standing in its patch
const GLIDE = 1.6; // seconds from the field to a bouquet
const INTRO = 3.4; // seconds from high above to the field

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const approach = (value, target, dt, rate = 4) => value + (target - value) * (1 - Math.exp(-dt * rate));

const pose = (pos, look, fov) => ({ pos: pos.clone(), look: look.clone(), fov });

/**
 * The garden page: one patch per day on a dark meadow. The camera opens high
 * above, settles in front of today's patch, and walks up to any patch you click,
 * where that day's full bouquet flies in as dots.
 */
export class GardenScene {
  constructor(container, days, { onChange } = {}) {
    this.container = container;
    this.days = days;
    this.onChange = onChange ?? (() => {});
    this.isCoarse = window.matchMedia('(pointer: coarse)').matches;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.motion = this.reducedMotion ? 0.25 : 1;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isCoarse ? 1.5 : 2));
    renderer.setClearColor(0x000000, 1);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.05, 200);

    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.quality = this.isCoarse || small ? 0.55 : 1;
    this.shared = { ...createSharedUniforms(), uFogNear: { value: 9 }, uFogFar: { value: 34 } };
    this.shared.uDot.value = 1;
    this.garden = new Garden(this.shared, days, { quality: this.quality });
    this.scene.add(this.garden.root);
    this.today = this.garden.patches[this.garden.patches.length - 1];

    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.5, 0.3, 0.7);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    // labels under the patches, positioned every frame
    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'garden-labels';
    container.appendChild(this.labelLayer);
    for (const p of this.garden.patches) {
      p.label = document.createElement('div');
      p.label.className = 'garden-label' + (p.today ? ' is-today' : '');
      p.label.textContent = `${p.day.label} · ${p.day.flower.name}` + (p.today ? ' · flower of the day' : '');
      this.labelLayer.appendChild(p.label);
    }
    this.nextLabel = document.createElement('div');
    this.nextLabel.className = 'garden-label is-next';
    this.nextLabel.textContent = 'next flower';
    this.labelLayer.appendChild(this.nextLabel);

    this.mode = 'intro';
    this.yaw = 0;
    this.yawTarget = 0;
    this.focusAmount = 0;
    this.hovered = null;
    this.focused = null;
    this.bouquet = null;
    this.cache = null;
    this.clock = new THREE.Clock();
    this.time = 0;

    this.onResize = this.onResize.bind(this);
    this.frame = this.frame.bind(this);
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onPointerLeave = () => this.setHover(null);
    this.onKey = this.onKey.bind(this);
    this.onWheel = this.onWheel.bind(this);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKey);
    const el = renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointerleave', this.onPointerLeave);
    el.addEventListener('wheel', this.onWheel, { passive: true });
    this.resizeObserver = new ResizeObserver(this.onResize);
    this.resizeObserver.observe(container);
    this.onResize();

    // start high above the garden and settle in front of today's patch
    const rest = this.restPose();
    const g = this.garden;
    const high = g.center.clone().addScaledVector(g.facing, rest.pos.distanceTo(g.center) * 0.8).addScaledVector(UP, 14);
    this.animate(pose(high, g.center, rest.fov), () => this.restPose(), this.reducedMotion ? 0.01 : INTRO, 0, () => {
      this.mode = 'field';
      this.prebuildToday();
    });
  }

  // --- camera poses -------------------------------------------------------

  /** In front of today's patch, the rest of the garden behind it. */
  restPose() {
    const g = this.garden;
    const portrait = this.aspect < 1;
    const fov = portrait ? 46 : 32;
    const T = this.today.center;
    const look = T.clone().lerp(g.center, 0.5).addScaledVector(UP, 0.35);
    const cam = new THREE.PerspectiveCamera(fov, this.aspect, 0.05, 200);
    const pos = new THREE.Vector3();
    const v = new THREE.Vector3();
    const xLimit = portrait ? 1.25 : 0.9; // on a phone the sides may run off: drag to look along
    // back away until every patch sits in the upper part of the screen, above the caption
    let d = 4;
    for (; d < 26; d += 0.25) {
      pos.copy(T).addScaledVector(g.facing, d).addScaledVector(UP, 1.1 + 0.4 * d);
      cam.position.copy(pos);
      cam.lookAt(look);
      cam.updateMatrixWorld();
      const fits = g.patches.every((p) => {
        // the front edge of each patch must stay clear of the caption
        v.copy(p.center).addScaledVector(g.facing, PATCH_RADIUS * 1.1).project(cam);
        const lo = v.y;
        v.copy(p.center).addScaledVector(UP, p.top).project(cam);
        return lo > (portrait ? -0.42 : -0.5) && v.y < 0.72 && Math.abs(v.x) < xLimit;
      });
      if (fits) break;
    }
    // drag turns the view around the middle of the garden
    pos.sub(g.center).applyAxisAngle(UP, this.yaw).add(g.center);
    look.sub(g.center).applyAxisAngle(UP, this.yaw).add(g.center);
    return { pos, look, fov };
  }

  /** Close to a patch, framed the way the flower-of-the-day page frames its bouquet. */
  focusPose() {
    const { holder, bounds, nudge } = this.bouquet;
    const fov = 30;
    const aspect = this.aspect;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const portrait = aspect < 1;
    const fillH = portrait ? 0.7 : 0.76;
    const top = portrait ? 0.08 : 0.07;
    const dW = size.x / ((portrait ? 0.74 : 0.9) * 2 * tanHalf * aspect);
    const dH = size.y / (fillH * 2 * tanHalf);
    const distance = Math.max(dW, dH) + size.z * 0.5;
    const viewH = 2 * tanHalf * (distance - size.z * 0.5);
    const shift = (0.5 - (top + fillH - size.y / viewH / 2)) * viewH;
    const nudgeX = portrait ? size.x * nudge : 0;
    holder.updateMatrixWorld();
    const look = holder.localToWorld(new THREE.Vector3(center.x + nudgeX, center.y - shift, center.z));
    const pos = holder.localToWorld(new THREE.Vector3(center.x + nudgeX, center.y - shift + distance * 0.06, center.z + distance));
    return { pos, look, fov };
  }

  animate(from, to, duration, arc = 0, done = null) {
    this.anim = { from, to, t0: this.time, duration, arc, done };
  }

  currentPose() {
    return pose(this.camera.position, this.lookAt ?? this.garden.center, this.camera.fov);
  }

  // --- focus and back -----------------------------------------------------

  makeBouquet(patch) {
    const s = BOUQUET_SCALE;
    const shared = {
      uTime: this.shared.uTime,
      uPx: this.shared.uPx,
      uReveal: { value: 0 },
      uDot: { value: s / Math.sqrt(this.quality) },
      uFade: { value: 1 },
    };
    const bouquet = new patch.day.flower.Bouquet(shared, { quality: this.quality });
    bouquet.motion = this.motion;
    // the meadow is its backdrop here: leave out the bouquet's own light streaks
    bouquet.root.traverse((o) => {
      if (o.isLineSegments && o.material.uniforms?.uSlide?.value > 0) o.visible = false;
    });
    const inner = new THREE.Group();
    inner.scale.setScalar(s);
    const b = bouquet.bounds;
    const c = b.getCenter(new THREE.Vector3());
    inner.position.set(-c.x * s, -b.min.y * s + 0.04, -c.z * s);
    inner.add(bouquet.root);
    const holder = new THREE.Group();
    holder.add(inner);
    // the bouquet faces out of the garden, the way the camera walks in
    const out = patch.center.clone().sub(this.garden.center).setY(0);
    if (out.lengthSq() < 0.25) out.copy(this.garden.facing);
    out.normalize();
    holder.position.copy(patch.center);
    holder.rotation.y = Math.atan2(out.x, out.z);
    const bounds = b.clone().applyMatrix4(new THREE.Matrix4().compose(inner.position, inner.quaternion, inner.scale));
    return { patch, bouquet, shared, holder, bounds, nudge: bouquet.viewNudgeX ?? 0.06 };
  }

  prebuildToday() {
    if (this.cache) return;
    const run = () => {
      if (this.disposed || this.cache || this.bouquet?.patch === this.today) return;
      this.cache = this.makeBouquet(this.today);
    };
    if ('requestIdleCallback' in window) this.idle = requestIdleCallback(run, { timeout: 2500 });
    else this.idle = setTimeout(run, 600);
  }

  focus(patch) {
    if (this.mode !== 'field' || !patch) return;
    this.setHover(null);
    if (this.bouquet) this.dropBouquet();
    this.bouquet = this.cache?.patch === patch ? this.cache : this.makeBouquet(patch);
    const b = this.bouquet;
    b.shared.uReveal.value = 0;
    b.shared.uFade.value = 1;
    b.start = this.time + (this.reducedMotion ? 0 : GLIDE * 0.35);
    b.leaving = null;
    this.scene.add(b.holder);
    this.focused = patch;
    this.mode = 'toFocus';
    this.onChange({ mode: 'focus', day: patch.day });
    this.animate(this.currentPose(), () => this.focusPose(), this.reducedMotion ? 0.3 : GLIDE, 0.9, () => {
      this.mode = 'focus';
    });
  }

  back() {
    if (this.mode !== 'focus' && this.mode !== 'toFocus') return;
    const b = this.bouquet;
    if (b) b.leaving = { t0: this.time, from: b.shared.uReveal.value };
    this.focused = null;
    this.mode = 'toField';
    this.onChange({ mode: 'field', day: null });
    this.animate(this.currentPose(), () => this.restPose(), this.reducedMotion ? 0.3 : 1.4, 0.6, () => {
      this.mode = 'field';
    });
  }

  dropBouquet() {
    const b = this.bouquet;
    if (!b) return;
    this.scene.remove(b.holder);
    if (b !== this.cache) b.bouquet.dispose();
    this.bouquet = null;
  }

  // --- input --------------------------------------------------------------

  pointer(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /** The patch under a point on screen, if any. */
  hit({ x, y }) {
    const w = this.width;
    const h = this.height;
    const v = new THREE.Vector3();
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    let best = null;
    let bestD = Infinity;
    for (const p of this.garden.patches) {
      v.copy(p.center).addScaledVector(UP, Math.min(0.5, p.top * 0.5) + p.lift).project(this.camera);
      if (v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      v.copy(p.center).addScaledVector(right, PATCH_RADIUS).project(this.camera);
      const ex = (v.x * 0.5 + 0.5) * w;
      const radius = Math.max(30, Math.abs(ex - sx));
      const d = Math.hypot((x - sx) / radius, ((y - sy) / radius) * 1.3);
      if (d < 1 && d < bestD) {
        best = p;
        bestD = d;
      }
    }
    return best;
  }

  setHover(p) {
    if (p === this.hovered) return;
    this.hovered = p;
    this.renderer.domElement.style.cursor = p ? 'pointer' : '';
  }

  onPointerDown(e) {
    this.down = { ...this.pointer(e), yaw: this.yawTarget, moved: false, id: e.pointerId };
    this.renderer.domElement.setPointerCapture?.(e.pointerId);
  }

  onPointerMove(e) {
    const pt = this.pointer(e);
    if (this.down) {
      const dx = pt.x - this.down.x;
      const dy = pt.y - this.down.y;
      if (Math.hypot(dx, dy) > 8) this.down.moved = true;
      if (this.down.moved && this.mode === 'field') {
        this.yawTarget = THREE.MathUtils.clamp(this.down.yaw - (dx / this.width) * 1.6, -1.1, 1.1);
      }
      return;
    }
    if (e.pointerType === 'mouse' && this.mode === 'field') this.setHover(this.hit(pt));
  }

  onPointerUp(e) {
    const d = this.down;
    this.down = null;
    if (!d) return;
    const pt = this.pointer(e);
    if (this.mode === 'focus' || this.mode === 'toFocus') {
      // swipe down, or a click away from the bouquet, goes back to the garden
      if (d.moved) {
        if (pt.y - d.y > 60) this.back();
      } else if (!this.insideBouquet(pt)) this.back();
      return;
    }
    if (!d.moved && this.mode === 'field') this.focus(this.hit(pt));
  }

  insideBouquet({ x, y }) {
    const b = this.bouquet;
    if (!b) return false;
    b.holder.updateMatrixWorld();
    const box = b.bounds.clone().applyMatrix4(b.holder.matrixWorld);
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    const v = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(this.camera);
      const sx = (v.x * 0.5 + 0.5) * this.width;
      const sy = (-v.y * 0.5 + 0.5) * this.height;
      x0 = Math.min(x0, sx);
      x1 = Math.max(x1, sx);
      y0 = Math.min(y0, sy);
      y1 = Math.max(y1, sy);
    }
    return x >= x0 && x <= x1 && y >= y0 && y <= y1;
  }

  onKey(e) {
    if (e.key === 'Escape') this.back();
    else if (e.key === 'Enter' && this.mode === 'field' && document.activeElement === document.body) this.focus(this.today);
  }

  onWheel(e) {
    if (e.deltaY > 30 && (this.mode === 'focus' || this.mode === 'toFocus')) this.back();
  }

  // --- frame loop ---------------------------------------------------------

  onResize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.width = w;
    this.height = h;
    this.aspect = w / h;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.bufferH = this.renderer.getDrawingBufferSize(new THREE.Vector2()).y;
  }

  start() {
    this.clock.start();
    this.raf = requestAnimationFrame(this.frame);
  }

  frame() {
    this.raf = requestAnimationFrame(this.frame);
    const now = this.clock.getElapsedTime();
    const dt = Math.min(0.1, now - this.time);
    this.time = now;
    const t = this.time;
    this.shared.uTime.value = t;
    this.shared.uReveal.value = this.reducedMotion ? 1 : reveal(t, 4.2);

    // camera
    this.yaw = approach(this.yaw, this.yawTarget, dt, 5);
    let cam;
    if (this.anim) {
      const a = this.anim;
      const e = ease(clamp01((t - a.t0) / a.duration));
      const to = a.to();
      cam = {
        pos: a.from.pos.clone().lerp(to.pos, e).addScaledVector(UP, a.arc * Math.sin(Math.PI * e)),
        look: a.from.look.clone().lerp(to.look, e),
        fov: a.from.fov + (to.fov - a.from.fov) * e,
      };
      if (e >= 1) {
        this.anim = null;
        a.done?.();
      }
    } else {
      cam = this.mode === 'focus' && this.bouquet ? this.focusPose() : this.restPose();
    }
    const drift = cameraDrift(t, this.motion * (this.mode === 'focus' ? 0.5 : 1.6));
    this.camera.position.copy(cam.pos).add(new THREE.Vector3(drift.x, drift.y, 0).applyQuaternion(this.camera.quaternion));
    this.lookAt = cam.look;
    if (this.camera.fov !== cam.fov) {
      this.camera.fov = cam.fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(cam.look);
    this.camera.updateMatrixWorld();
    this.shared.uPx.value = this.bufferH / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));

    // the garden dims while a bouquet is in focus
    const focusing = this.mode === 'toFocus' || this.mode === 'focus';
    this.focusAmount = approach(this.focusAmount, focusing ? 1 : 0, dt, 3);
    const f = this.focusAmount;
    for (const p of this.garden.patches) {
      p.hover = approach(p.hover, p === this.hovered ? 1 : 0, dt, 8);
      p.lift = 0.07 * p.hover;
      // the patch being looked at dissolves dot by dot to make way for its bouquet
      p.gone = approach(p.gone, p === this.focused ? 1 : 0, dt, p === this.focused ? 2.5 : 1.5);
      p.keep.value = 1 - p.gone;
      p.group.visible = p.gone < 0.995;
      p.fade.value = (1 + 0.3 * p.hover) * (1 - 0.68 * f * (1 - p.gone));
    }
    this.garden.grassFade.value = 1 - 0.45 * f;
    this.garden.mistFade.value = 1 - 0.3 * f;
    this.garden.nextFade.value = 1 - 0.85 * f;
    this.garden.update(t, this.motion);
    this.bloom.strength = 0.5 - 0.18 * f;
    this.bloom.threshold = 0.7 + 0.02 * f;

    // the bouquet flies in as dots, and scatters again on the way back
    const b = this.bouquet;
    if (b) {
      if (b.leaving) {
        const k = clamp01((t - b.leaving.t0) / (this.reducedMotion ? 0.3 : 1.1));
        b.shared.uReveal.value = b.leaving.from * (1 - k);
        b.shared.uFade.value = 1 - k * k;
        if (k >= 1) this.dropBouquet();
      } else {
        b.shared.uReveal.value = this.reducedMotion ? 1 : reveal(Math.max(0, t - b.start));
      }
      b?.bouquet.update(t);
    }

    this.updateLabels(1 - f);
    this.composer.render();
  }

  updateLabels(visible) {
    const v = new THREE.Vector3();
    const toCam = new THREE.Vector3();
    const place = (el, at, show) => {
      v.copy(at).project(this.camera);
      const on = show && visible > 0.02 && v.z < 1;
      el.style.opacity = on ? String(visible * (show === true ? 1 : show)) : '0';
      if (on) el.style.transform = `translate(${(v.x * 0.5 + 0.5) * this.width}px, ${(-v.y * 0.5 + 0.5) * this.height}px) translate(-50%, 0)`;
    };
    const intro = this.mode === 'intro' ? 0 : 1;
    for (const p of this.garden.patches) {
      // under the front edge of the patch, as seen from here
      toCam.copy(this.camera.position).sub(p.center).setY(0).normalize();
      const at = p.center.clone().addScaledVector(toCam, PATCH_RADIUS * 1.05);
      place(p.label, at, intro && (p.today ? 1 : p.hover > 0.05 ? p.hover : 0));
    }
    toCam.copy(this.camera.position).sub(this.garden.nextCenter).setY(0).normalize();
    place(this.nextLabel, this.garden.nextCenter.clone().addScaledVector(toCam, PATCH_RADIUS), intro && 0.8);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    if (this.idle) ('cancelIdleCallback' in window ? cancelIdleCallback(this.idle) : clearTimeout(this.idle));
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKey);
    this.resizeObserver.disconnect();
    if (this.bouquet && this.bouquet !== this.cache) this.bouquet.bouquet.dispose();
    this.cache?.bouquet.dispose();
    this.garden.dispose();
    this.labelLayer.remove();
    this.composer.passes.forEach((p) => p.dispose && p.dispose());
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
