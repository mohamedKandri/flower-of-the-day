import * as THREE from 'three';
import { PointBuilder, LineBuilder } from '../lily/cloud.js';
import { createPointsMaterial, createLinesMaterial } from '../lily/materials.js';
import { createRandom } from '../lily/random.js';
import { STREAK } from '../lily/palette.js';
import { GLYPHS, PLANTING, ACCENT, Pen, genericGlyph } from './glyphs.js';

export const PATCH_RADIUS = 1.25;
const SPACING = 2.25;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/**
 * Where the n-th day's patch lies. A sunflower spiral: the first day sits in the
 * middle, every new day takes the next place further out, and nothing ever moves.
 */
export function patchCenter(i) {
  const r = SPACING * Math.sqrt(i + 0.5);
  const th = i * GOLDEN + 2.2;
  return new THREE.Vector3(Math.cos(th) * r, 0, Math.sin(th) * r);
}

/**
 * The whole field: one patch per day, grass, mist on the horizon, a halo over
 * today's patch and a dashed empty plot where the next flower will grow.
 */
export class Garden {
  constructor(shared, days, { quality = 1 } = {}) {
    this.root = new THREE.Group();
    this.root.name = 'garden';
    this.disposables = [];
    this.patches = [];
    const rng = createRandom(41);

    const centers = days.map((_, i) => patchCenter(i));
    this.center = centers.reduce((s, c) => s.add(c), new THREE.Vector3()).multiplyScalar(1 / centers.length);
    const todayIndex = days.length - 1;
    // every patch faces the way the visitor first looks at the garden
    this.facing = centers[todayIndex].clone().sub(this.center).setY(0);
    if (this.facing.lengthSq() < 1e-4) this.facing.set(0, 0, 1);
    this.facing.normalize();
    this.radius = Math.max(...centers.map((c) => c.distanceTo(this.center))) + PATCH_RADIUS;

    days.forEach((day, i) => this.patches.push(this.buildPatch(shared, day, i, centers[i], i === todayIndex, quality)));

    this.nextCenter = patchCenter(days.length);
    this.buildNextPlot(shared, rng);
    this.buildGrass(shared, rng, quality, centers);
    this.buildMist(shared, rng, quality);
  }

  material(kind, shared, opts) {
    const m = kind === 'points' ? createPointsMaterial(shared, opts) : createLinesMaterial(shared, opts);
    this.disposables.push(m);
    return m;
  }

  add(object, geometry) {
    this.root.add(object);
    this.disposables.push(geometry);
    return object;
  }

  buildPatch(shared, day, index, center, today, quality) {
    const id = day.flower.id;
    const rng = createRandom(101 + index * 7919);
    const fade = { value: 1 };
    const keep = { value: 1 };
    const group = new THREE.Group();
    this.root.add(group);

    const cloud = new PointBuilder(rng);
    const pen = new Pen(cloud, rng, { quality, glow: today ? 1.28 : 0.92, delay: [0.05 + 0.04 * index, 0.75] });
    const glyph = GLYPHS[id] ?? genericGlyph(ACCENT[id] ?? '#ffffff');
    const { count = 18, scatter = 0 } = PLANTING[id] ?? {};

    // plants on a jittered spiral inside the patch, a little thinner towards the edge
    for (let k = 0; k < count; k++) {
      const r = PATCH_RADIUS * 0.82 * Math.sqrt((k + 0.5) / count) + rng.signed(0.08);
      const th = k * GOLDEN + rng.signed(0.4);
      const base = center.clone().add(new THREE.Vector3(Math.cos(th) * r, 0, Math.sin(th) * r));
      glyph(pen, base, this.facing);
    }
    for (let k = 0; k < scatter; k++) {
      const r = PATCH_RADIUS * 1.15 * Math.sqrt(rng());
      const th = rng() * Math.PI * 2;
      glyph(pen, center.clone().add(new THREE.Vector3(Math.cos(th) * r, 0, Math.sin(th) * r)), this.facing, { tree: false });
    }

    const geometry = cloud.build();
    const pts = new THREE.Points(geometry, this.material('points', { ...shared, uFade: fade, uKeep: keep }, 0.35));
    pts.renderOrder = 1;
    group.add(pts);
    this.disposables.push(geometry);

    // a slowly turning halo of light over today's patch
    let halo = null;
    if (today) {
      const hc = new PointBuilder(rng);
      const accent = new THREE.Color(ACCENT[id] ?? '#ffffff');
      const p = new THREE.Vector3();
      const n = new THREE.Vector3(0, 1, 0);
      for (let k = 0; k < Math.round(90 * Math.max(0.6, quality)); k++) {
        const r = PATCH_RADIUS * (0.2 + 1.1 * Math.sqrt(rng()));
        const th = rng() * Math.PI * 2;
        p.set(Math.cos(th) * r, 0.15 + 1.6 * Math.pow(rng(), 1.6), Math.sin(th) * r);
        const c = accent.clone().lerp(new THREE.Color('#fff6e0'), rng() * 0.6).multiplyScalar(0.9 + rng() * 0.5);
        hc.add(p, n, c, 0.01 + 0.016 * Math.pow(rng(), 2), 1, 0.4 + 0.5 * rng());
      }
      // and a ring of light on the ground around it
      for (let k = 0; k < Math.round(220 * Math.max(0.6, quality)); k++) {
        const th = rng() * Math.PI * 2;
        const r = PATCH_RADIUS * (1.08 + rng.signed(0.04));
        p.set(Math.cos(th) * r, 0.01, Math.sin(th) * r);
        hc.add(p, n, accent.clone().multiplyScalar(0.45 + 0.3 * rng()), 0.011, 0, 0.6 + 0.4 * rng());
      }
      const hg = hc.build();
      halo = new THREE.Points(hg, this.material('points', { ...shared, uFade: fade, uKeep: keep }, 1));
      halo.position.copy(center);
      halo.renderOrder = 3;
      group.add(halo);
      this.disposables.push(hg);
    }

    const top = geometry.boundingBox.max.y;
    return { day, index, center, today, group, fade, keep, halo, top, hover: 0, lift: 0, gone: 0 };
  }

  buildNextPlot(shared, rng) {
    const lines = new LineBuilder(rng);
    const c = new THREE.Color('#9a9aa8');
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const dashes = 42;
    for (let k = 0; k < dashes; k++) {
      const t0 = (k / dashes) * Math.PI * 2;
      const t1 = t0 + (Math.PI * 2) / dashes / 2;
      a.set(Math.cos(t0), 0, Math.sin(t0)).multiplyScalar(PATCH_RADIUS * 0.9).add(this.nextCenter).setY(0.02);
      b.set(Math.cos(t1), 0, Math.sin(t1)).multiplyScalar(PATCH_RADIUS * 0.9).add(this.nextCenter).setY(0.02);
      lines.add(a, b, c, 0.55, c, 0.55, 0.85);
    }
    this.nextFade = { value: 1 };
    const g = lines.build();
    this.add(new THREE.LineSegments(g, this.material('lines', { ...shared, uFade: this.nextFade }, {})), g);
  }

  buildGrass(shared, rng, quality, centers) {
    const lines = new LineBuilder(rng);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const dark = new THREE.Color('#1F3A1C');
    const light = new THREE.Color('#4F7A3E');
    const reach = this.radius + 9;
    const count = Math.round(9000 * quality);
    for (let k = 0; k < count; k++) {
      // denser round the patches, thinning out towards the horizon
      let x;
      let z;
      if (k % 3 === 0) {
        const c = centers[Math.floor(rng() * centers.length)];
        const r = PATCH_RADIUS * 1.3 * Math.sqrt(rng());
        const th = rng() * Math.PI * 2;
        x = c.x + Math.cos(th) * r;
        z = c.z + Math.sin(th) * r;
      } else {
        const r = reach * Math.pow(rng(), 0.7);
        const th = rng() * Math.PI * 2;
        x = this.center.x + Math.cos(th) * r;
        z = this.center.z + Math.sin(th) * r;
      }
      const h = 0.05 + 0.16 * rng();
      a.set(x, 0, z);
      b.set(x + rng.signed(0.04), h, z + rng.signed(0.04));
      const col = dark.clone().lerp(light, rng());
      lines.add(a, b, col, 0.5, col, 0.15 + 0.45 * rng(), 0.1 + 0.6 * rng());
    }
    const g = lines.build();
    this.grassFade = { value: 1 };
    const grass = this.add(new THREE.LineSegments(g, this.material('lines', { ...shared, uFade: this.grassFade }, { sway: 2.5 })), g);
    grass.renderOrder = 0;
  }

  /** Long faint smears low on the horizon, all the way round. */
  buildMist(shared, rng, quality) {
    const lines = new LineBuilder(rng);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const count = Math.round(2600 * Math.max(0.5, quality));
    for (let k = 0; k < count; k++) {
      const th = rng() * Math.PI * 2;
      const r = this.radius + 10 + 14 * rng();
      const y = 0.2 + 3.4 * Math.pow(rng(), 2);
      const len = 1 + 6 * Math.pow(rng(), 1.5);
      const t = new THREE.Vector3(-Math.sin(th), 0, Math.cos(th));
      a.set(this.center.x + Math.cos(th) * r, y, this.center.z + Math.sin(th) * r).addScaledVector(t, -len / 2);
      b.copy(a).addScaledVector(t, len);
      const alpha = 0.05 + 0.35 * Math.pow(rng(), 2);
      lines.add(a, b, STREAK, alpha, STREAK, alpha * (0.3 + 0.7 * rng()), 0.3 + 0.6 * rng());
    }
    const g = lines.build();
    this.mistFade = { value: 1 };
    this.add(new THREE.LineSegments(g, this.material('lines', { ...shared, uFade: this.mistFade }, { slide: 0.25 })), g);
  }

  update(t, motion = 1) {
    for (const p of this.patches) {
      p.group.position.y = p.lift;
      if (p.halo) {
        p.halo.rotation.y = t * 0.05 * motion;
        p.halo.position.y = 0.05 * Math.sin(t * 0.6) * motion;
      }
    }
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
