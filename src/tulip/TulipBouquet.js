import * as THREE from 'three';
import { PointBuilder, LineBuilder } from '../lily/cloud.js';
import { createPointsMaterial, createLinesMaterial } from '../lily/materials.js';
import { buildStreaks } from '../lily/streaks.js';
import { createRandom } from '../lily/random.js';
import { breathing, sway } from '../lily/animation.js';
import { addTulipHead, addTulipBud, addStrapLeaf, addTulipStem, addBand } from './parts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Rotation whose local +Z points along `z`, local +X towards `xHint`. */
function basis(z, xHint) {
  const Z = z.clone().normalize();
  const X = xHint.clone().addScaledVector(Z, -xHint.dot(Z)).normalize();
  const Y = new THREE.Vector3().crossVectors(Z, X);
  return new THREE.Matrix4().makeBasis(X, Y, Z);
}

// Layout from the tulip design board: three goblets on tall stems, a tight
// bud at the top, one bloom blown open bottom right, broad strap leaves from
// a lilac band. `at` is the bottom of each cup; `axis` is where it opens.
const BASE = V(0.06, -1.22, 0);
const FLOWERS = [
  { at: V(-0.52, 0.5, 0.05), axis: V(-0.12, 1, 0.3), open: 0, scale: 1.05, delay: 0.0, phase: 0.0 },
  { at: V(0.64, 0.2, 0.1), axis: V(0.2, 1, 0.35), open: 0, scale: 1.0, delay: 0.12, phase: 2.1 },
  { at: V(-0.31, -0.55, 0.18), axis: V(-0.28, 1, 0.35), open: 0, scale: 0.95, delay: 0.22, phase: 4.2 },
  { at: V(0.83, -0.6, 0.06), axis: V(0.35, 0.6, 1), open: 1, scale: 0.85, delay: 0.3, phase: 3.3 },
];
const BUD = { at: V(0.26, 0.78, -0.04), axis: V(0.05, 1, 0.15), delay: 0.05, phase: 1.3 };
const LEAF_TIPS = [
  { tip: V(-0.95, 0.07, -0.06), side: -1 },
  { tip: V(1.02, 0.05, -0.45), side: 1 },
  { tip: V(-0.86, -0.88, 0.08), side: -1 },
  { tip: V(1.2, -0.75, 0.06), side: 1 },
  { tip: V(-0.07, 0.07, 0.12), side: -1 },
];

export class TulipBouquet {
  constructor(shared, { quality = 1, seed = 17 } = {}) {
    const rng = createRandom(seed);
    this.root = new THREE.Group();
    this.root.name = 'tulip-bouquet';
    this.items = [];
    this.disposables = [];
    this.bounds = new THREE.Box3();
    this.viewNudgeX = 0.1;

    const pointsMat = createPointsMaterial(shared, 1);
    const staticMat = createPointsMaterial(shared, 0);
    const hairMat = createLinesMaterial(shared, { sway: 1 });
    const streakMat = createLinesMaterial(shared, { slide: 0.04 });
    this.disposables.push(pointsMat, staticMat, hairMat, streakMat);

    const stemCloud = new PointBuilder(rng);
    const stemHairs = new LineBuilder(rng);
    const stemCurve = (from, bend) =>
      new THREE.CatmullRomCurve3(
        [from, from.clone().lerp(BASE, 0.35).add(bend), from.clone().lerp(BASE, 0.75).add(bend.clone().multiplyScalar(0.4)), BASE],
        false,
        'centripetal',
      );

    const addItem = (at, matrix, build, phase, amp) => {
      const pivot = new THREE.Group();
      pivot.position.copy(at);
      const points = new PointBuilder(rng);
      const hairs = new LineBuilder(rng);
      build(points, hairs, matrix);
      const pg = points.build();
      const pm = new THREE.Points(pg, pointsMat);
      pm.renderOrder = 1;
      pivot.add(pm);
      this.disposables.push(pg);
      if (hairs.count) {
        const hg = hairs.build();
        const hm = new THREE.LineSegments(hg, hairMat);
        hm.renderOrder = 2;
        pivot.add(hm);
        this.disposables.push(hg);
      }
      this.root.add(pivot);
      this.bounds.union(pg.boundingBox.clone().translate(at));
      this.items.push({ pivot, phase, amp });
    };

    // --- tulips
    for (const fl of FLOWERS) {
      const m = basis(fl.axis, V(1, 0, 0.2)).multiply(new THREE.Matrix4().makeScale(fl.scale, fl.scale, fl.scale));
      addItem(fl.at, m, (pts, hairs, mm) => addTulipHead(pts, hairs, mm, rng, quality, fl.delay, fl.open), fl.phase, fl.open ? 0.7 : 1);
      const from = fl.at.clone().addScaledVector(fl.axis.clone().normalize(), 0.03);
      addTulipStem(stemCloud, stemCurve(from, V(fl.at.x * -0.15, 0, -0.04)), rng, quality, 0.012, fl.delay);
    }

    // --- bud
    addItem(BUD.at, basis(BUD.axis, V(1, 0, 0.2)), (pts, _h, m) => addTulipBud(pts, m, rng, quality, BUD.delay), BUD.phase, 1.1);
    addTulipStem(stemCloud, stemCurve(BUD.at.clone().add(V(0, 0.02, 0)), V(0.02, 0, 0)), rng, quality, 0.01, BUD.delay);

    // --- broad leaves and the lilac band
    for (const lf of LEAF_TIPS) {
      const from = BASE.clone().add(V(lf.side * 0.02, 0.02, lf.tip.z * 0.3));
      const dir = lf.tip.clone().sub(from);
      const len = dir.length() * 0.97;
      const m = basis(dir, V(lf.side * 0.5, -0.2, 1)).setPosition(from);
      addStrapLeaf(stemCloud, m, rng, quality, len, 0.35);
    }
    addBand(stemCloud, BASE.clone().add(V(0, 0.09, 0)), rng, quality, 0.4);

    const sg = stemCloud.build();
    this.root.add(new THREE.Points(sg, staticMat));
    this.bounds.union(sg.boundingBox);
    this.disposables.push(sg);
    if (stemHairs.count) {
      const hg = stemHairs.build();
      const hm = new THREE.LineSegments(hg, hairMat);
      hm.renderOrder = 2;
      this.root.add(hm);
      this.disposables.push(hg);
    }

    // --- light streaks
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
      it.pivot.rotation.set(s.x, s.y, s.x * 0.5);
      it.pivot.scale.setScalar(1 + 0.012 * k * Math.sin((t * Math.PI * 2) / 9 + it.phase));
    }
    this.root.position.y = 0.05 * k * Math.sin(t * 0.42) + 0.006 * breath * k;
    this.root.rotation.y = 0.075 * k * Math.sin(t * 0.13);
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
