import * as THREE from 'three';
import { PointBuilder, LineBuilder } from '../lily/cloud.js';
import { createPointsMaterial, createLinesMaterial } from '../lily/materials.js';
import { buildStreaks } from '../lily/streaks.js';
import { createRandom } from '../lily/random.js';
import { breathing, sway } from '../lily/animation.js';
import { addBlossom, addCherryBud, addSmallLeaf, addBranch, addRibbon, addLoosePetal } from './parts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Rotation whose local +Z points along `z`, local +X towards `xHint`. */
function basis(z, xHint) {
  const Z = z.clone().normalize();
  const X = xHint.clone().addScaledVector(Z, -xHint.dot(Z)).normalize();
  const Y = new THREE.Vector3().crossVectors(Z, X);
  return new THREE.Matrix4().makeBasis(X, Y, Z);
}

// Layout from the cherry blossom design board: three dark branches rise from
// a pink ribbon, split into twigs, and carry clusters of small blossoms.
const BASE = V(0.06, -1.18, 0);
const BRANCHES = [
  { tip: V(-1.05, 0.7, 0.05), ctrl: V(-0.62, -0.42, 0.08), r0: 0.034, twigs: [[0.45, -0.9, 0.5], [0.7, 0.8, 0.38]], phase: 0 },
  { tip: V(0.98, 0.4, 0.0), ctrl: V(0.74, -0.59, 0.06), r0: 0.032, twigs: [[0.4, 0.9, 0.4], [0.68, -0.7, 0.4]], phase: 2.3 },
  { tip: V(0.3, 1.35, -0.08), ctrl: V(-0.09, 0.08, -0.04), r0: 0.03, twigs: [[0.55, 0.8, 0.42], [0.78, -0.9, 0.3]], phase: 4.4 },
];
const FALLING = 16;

export class CherryBouquet {
  constructor(shared, { quality = 1, seed = 29 } = {}) {
    const rng = createRandom(seed);
    this.root = new THREE.Group();
    this.root.name = 'cherry-bouquet';
    this.items = [];
    this.fallers = [];
    this.disposables = [];
    this.bounds = new THREE.Box3();
    this.viewNudgeX = 0.16;

    const pointsMat = createPointsMaterial(shared, 1);
    const staticMat = createPointsMaterial(shared, 0);
    const hairMat = createLinesMaterial(shared, { sway: 1 });
    const streakMat = createLinesMaterial(shared, { slide: 0.04 });
    this.disposables.push(pointsMat, staticMat, hairMat, streakMat);

    const blossomCluster = (cloud, hairs, at, n, spread, delay) => {
      for (let i = 0; i < n; i++) {
        const p = at.clone().add(V((rng() - 0.5) * 2 * spread, (rng() - 0.5) * 2 * spread, (rng() - 0.2) * spread));
        if (rng() < 0.18) {
          addCherryBud(cloud, p, 0.011 + 0.004 * rng(), rng, quality, delay);
          continue;
        }
        const face = V((rng() - 0.5) * 1.1, (rng() - 0.3) * 0.9, 1);
        const m = basis(face, V(1, 0, 0)).setPosition(p);
        addBlossom(cloud, hairs, m, rng, quality, delay + rng() * 0.3, 1.1 + 0.35 * rng());
      }
    };

    // each branch (with its twigs and blossoms) sways as one pivot at the base
    BRANCHES.forEach((br, bi) => {
      const pivot = new THREE.Group();
      pivot.position.copy(BASE);
      const cloud = new PointBuilder(rng);
      const hairs = new LineBuilder(rng);
      const curve = new THREE.QuadraticBezierCurve3(V((bi - 1) * 0.01, 0, 0), br.ctrl.clone().sub(BASE), br.tip.clone().sub(BASE));
      const delay = bi * 0.1;
      addBranch(cloud, curve, br.r0, 0.006, rng, quality, delay);

      const clusters = 7;
      for (let k = 0; k < clusters; k++) {
        const t = 0.3 + 0.7 * (k / (clusters - 1));
        blossomCluster(cloud, hairs, curve.getPointAt(t), 5, 0.075, delay + 0.4 + t * 0.6);
      }
      for (const [t, side, len] of br.twigs) {
        const p = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        const dir = tan.clone().applyAxisAngle(V(0, 0, 1), side).add(V(0, 0, (rng() - 0.5) * 0.4)).normalize();
        const end = p.clone().addScaledVector(dir, len);
        const mid = p.clone().addScaledVector(dir, len * 0.5).add(tan.clone().multiplyScalar(-0.06 * Math.sign(side)));
        const twig = new THREE.QuadraticBezierCurve3(p, mid, end);
        addBranch(cloud, twig, br.r0 * 0.45 * (1 - t * 0.4), 0.004, rng, quality, delay + 0.3 + t * 0.4);
        blossomCluster(cloud, hairs, end, 6, 0.075, delay + 0.6 + t * 0.4);
        blossomCluster(cloud, hairs, twig.getPointAt(0.55), 3, 0.05, delay + 0.6 + t * 0.4);
        const lp = twig.getPointAt(0.25);
        const ld = dir.clone().applyAxisAngle(V(0, 0, 1), -Math.sign(side) * 1.0).add(V(0, 0, 0.3));
        addSmallLeaf(cloud, basis(ld, V(0, 0, 1)).setPosition(lp), rng, quality, 0.075, delay + 0.5);
      }

      const geo = cloud.build();
      const pts = new THREE.Points(geo, pointsMat);
      pts.renderOrder = 1;
      pivot.add(pts);
      this.disposables.push(geo);
      if (hairs.count) {
        const hg = hairs.build();
        const hm = new THREE.LineSegments(hg, hairMat);
        hm.renderOrder = 2;
        pivot.add(hm);
        this.disposables.push(hg);
      }
      this.root.add(pivot);
      this.bounds.union(geo.boundingBox.clone().translate(BASE));
      this.items.push({ pivot, phase: br.phase, amp: 0.35 });
    });

    // ribbon around the three branches
    const staticCloud = new PointBuilder(rng);
    addRibbon(staticCloud, BASE.clone().add(V(0, 0.12, 0)), rng, quality, 0.4);
    const sg = staticCloud.build();
    this.root.add(new THREE.Points(sg, staticMat));
    this.disposables.push(sg);

    // loose petals that keep drifting down through the bouquet
    const b = this.bounds;
    for (let i = 0; i < FALLING; i++) {
      const cloud = new PointBuilder(rng);
      addLoosePetal(cloud, rng, quality);
      const geo = cloud.build();
      const obj = new THREE.Points(geo, pointsMat);
      obj.renderOrder = 3;
      this.root.add(obj);
      this.disposables.push(geo);
      this.fallers.push({
        obj,
        x: b.min.x + 0.25 + rng() * (b.max.x - b.min.x - 0.5),
        z: 0.1 + rng() * 0.3,
        top: b.max.y - 0.2,
        span: b.max.y - b.min.y - 0.3,
        speed: 0.05 + 0.04 * rng(),
        offset: rng(),
        spin: V(0.6 + rng(), 0.4 + rng(), 0.3 + rng() * 0.5),
        phase: rng() * Math.PI * 2,
      });
    }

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
      it.pivot.rotation.set(s.x * 0.5, s.y * 0.5, s.x * 0.3);
    }
    for (const f of this.fallers) {
      const u = (f.offset + (t * f.speed * Math.max(0.3, k)) / f.span * 1.0) % 1;
      f.obj.position.set(f.x + 0.08 * Math.sin(t * 0.7 + f.phase), f.top - u * f.span, f.z);
      f.obj.rotation.set(t * f.spin.x + f.phase, t * f.spin.y, t * f.spin.z);
      // fade in at the top and out at the bottom
      f.obj.scale.setScalar(Math.min(1, u * 8, (1 - u) * 8));
    }
    this.root.position.y = 0.05 * k * Math.sin(t * 0.42) + 0.006 * breath * k;
    this.root.rotation.y = 0.075 * k * Math.sin(t * 0.13);
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
