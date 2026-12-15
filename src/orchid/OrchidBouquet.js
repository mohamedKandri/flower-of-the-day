import * as THREE from 'three';
import { PointBuilder } from '../lily/cloud.js';
import { createPointsMaterial, createLinesMaterial } from '../lily/materials.js';
import { buildStreaks } from '../lily/streaks.js';
import { createRandom } from '../lily/random.js';
import { breathing, sway } from '../lily/animation.js';
import { addOrchidFlower, addOrchidBud, addOvalLeaf, addTube } from './parts.js';
import { ORCHID_GREEN } from './palette.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Rotation whose local +Z points along `z`, local +X towards `xHint`. */
function basis(z, xHint) {
  const Z = z.clone().normalize();
  const X = xHint.clone().addScaledVector(Z, -xHint.dot(Z)).normalize();
  const Y = new THREE.Vector3().crossVectors(Z, X);
  return new THREE.Matrix4().makeBasis(X, Y, Z);
}

// Layout from the orchid design board: three arching spikes rising from a
// cluster of broad leaves. Flowers shrink towards each tip; buds finish it.
const BASE = V(0.06, -1.1, 0);
const SPRAYS = [
  { tip: V(-1.1, 0.36, 0.05), ctrl: V(-0.68, 1.45, 0.1), n: 6, scale: 1.0, side: -1, phase: 0.0 },
  { tip: V(1.08, 0.0, 0.0), ctrl: V(0.85, 1.4, 0.05), n: 6, scale: 0.95, side: 1, phase: 2.2 },
  { tip: V(0.3, 1.3, -0.1), ctrl: V(-0.14, 0.45, -0.05), n: 4, scale: 0.85, side: 1, phase: 4.1 },
];
const LEAVES = [
  { dir: V(-1, 0.2, 0.35), len: 0.62 },
  { dir: V(1, 0.18, 0.3), len: 0.66 },
  { dir: V(-1, -0.1, -0.4), len: 0.52 },
  { dir: V(1, -0.12, -0.45), len: 0.54 },
];

export class OrchidBouquet {
  constructor(shared, { quality = 1, seed = 23 } = {}) {
    const rng = createRandom(seed);
    this.root = new THREE.Group();
    this.root.name = 'orchid-bouquet';
    this.items = [];
    this.disposables = [];
    this.bounds = new THREE.Box3();
    this.viewNudgeX = 0.12;

    const pointsMat = createPointsMaterial(shared, 1);
    const staticMat = createPointsMaterial(shared, 0);
    const streakMat = createLinesMaterial(shared, { slide: 0.04 });
    this.disposables.push(pointsMat, staticMat, streakMat);

    const staticCloud = new PointBuilder(rng);

    // each spray (spike, its flowers and buds) sways as one pivot at the base
    SPRAYS.forEach((sp, si) => {
      const pivot = new THREE.Group();
      pivot.position.copy(BASE);
      const cloud = new PointBuilder(rng);
      const start = V(sp.side * 0.01, 0.05, 0);
      const curve = new THREE.QuadraticBezierCurve3(start, sp.ctrl.clone().sub(BASE), sp.tip.clone().sub(BASE));
      const delay = si * 0.12;
      addTube(cloud, curve, rng, quality, 0.0075, ORCHID_GREEN.spike, delay);

      for (let i = 0; i < sp.n; i++) {
        const t = 0.34 + (i / sp.n) * 0.56;
        const p = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        const side = i % 2 ? 1 : -1;
        const off = V(-tan.y, tan.x, 0).normalize().multiplyScalar(0.07 * side);
        const at = p.clone().add(off).add(V(0, -0.03, 0.04 + 0.02 * rng()));
        // short pedicel from the spike to the flower
        addTube(cloud, new THREE.LineCurve3(p, at.clone().add(V(0, 0.01, -0.02))), rng, quality, 0.004, ORCHID_GREEN.spike, delay + t * 0.4);
        const k = 1.22 * sp.scale * (1 - 0.3 * (i / sp.n));
        const face = V(0.18 * side + (rng() - 0.5) * 0.25, -0.05 + (rng() - 0.5) * 0.2, 1);
        const m = basis(face, V(1, 0, 0).applyAxisAngle(V(0, 0, 1), (rng() - 0.5) * 0.4));
        m.multiply(new THREE.Matrix4().makeScale(k, k, k)).setPosition(at);
        addOrchidFlower(cloud, m, rng, quality, delay + 0.15 + t * 0.6);
      }
      for (let b = 0; b < 3; b++) {
        const p = curve.getPointAt(0.92 + b * 0.035);
        addOrchidBud(cloud, p.add(V(0, -0.015, 0.01)), 0.024 - b * 0.006, rng, quality, delay + 0.9);
      }

      const geo = cloud.build();
      const pts = new THREE.Points(geo, pointsMat);
      pts.renderOrder = 1;
      pivot.add(pts);
      this.root.add(pivot);
      this.disposables.push(geo);
      this.bounds.union(geo.boundingBox.clone().translate(BASE));
      this.items.push({ pivot, phase: sp.phase, amp: 0.45 });
    });

    // broad leaves and a few aerial roots
    for (const lf of LEAVES) {
      const from = BASE.clone().add(V(Math.sign(lf.dir.x) * 0.02, 0, lf.dir.z * 0.05));
      const m = basis(lf.dir, V(0, 0.3, 1)).setPosition(from);
      addOvalLeaf(staticCloud, m, rng, quality, lf.len, 0.4);
    }
    for (let r = 0; r < 6; r++) {
      const a = Math.PI * (0.15 + 0.7 * rng());
      const len = 0.25 + 0.3 * rng();
      const end = BASE.clone().add(V(Math.cos(a) * len, -0.15 - 0.2 * rng(), (rng() - 0.5) * 0.3));
      const mid = BASE.clone().lerp(end, 0.5).add(V((rng() - 0.5) * 0.15, -0.03, 0.05));
      addTube(staticCloud, new THREE.QuadraticBezierCurve3(BASE.clone().add(V(0, -0.02, 0)), mid, end), rng, quality, 0.009, ORCHID_GREEN.root, 0.5);
    }

    const sg = staticCloud.build();
    this.root.add(new THREE.Points(sg, staticMat));
    this.bounds.union(sg.boundingBox);
    this.disposables.push(sg);

    const streaks = buildStreaks(rng, this.bounds, Math.round(900 * Math.max(0.5, quality)));
    const sm = new THREE.LineSegments(streaks, streakMat);
    sm.renderOrder = 0;
    this.root.add(sm);
    this.disposables.push(streaks);

    this.motion = 1;
  }

  update(t) {
    const k = this.motion;
    const breath = breathing(t);
    for (const it of this.items) {
      const s = sway(t, it.phase, k * it.amp);
      it.pivot.rotation.set(s.x * 0.6, s.y * 0.6, s.x * 0.35);
    }
    this.root.position.y = 0.05 * k * Math.sin(t * 0.42) + 0.006 * breath * k;
    this.root.rotation.y = 0.075 * k * Math.sin(t * 0.13);
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
