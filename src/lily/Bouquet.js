import * as THREE from 'three';
import { PointBuilder, LineBuilder } from './cloud.js';
import { addLilyHead, addWiltedHead, addBud, addLeaf, addStem, addBand } from './parts.js';
import { createPointsMaterial, createLinesMaterial } from './materials.js';
import { buildStreaks } from './streaks.js';
import { createRandom } from './random.js';
import { breathing, sway } from './animation.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Rotation whose local +Z points along `z`, local +X towards `xHint`. */
function basis(z, xHint) {
  const Z = z.clone().normalize();
  const X = xHint.clone().addScaledVector(Z, -xHint.dot(Z)).normalize();
  const Y = new THREE.Vector3().crossVectors(Z, X);
  return new THREE.Matrix4().makeBasis(X, Y, Z);
}

// Composition taken from the reference: three open lilies stacked in a
// loose zig-zag, a closed bud on top, a wilted bloom hanging bottom right.
const BASE = V(0.04, -1.78, 0);
const FLOWERS = [
  { at: V(-0.5, 0.8, 0.05), face: V(0.55, 0.28, 1), delay: 0.0, phase: 0.0 },
  { at: V(0.56, 0.0, 0.12), face: V(-0.7, 0.12, 0.9), delay: 0.12, phase: 2.1 },
  { at: V(-0.36, -0.9, 0.2), face: V(0.3, 0.75, 0.9), delay: 0.22, phase: 4.2 },
];
const BUD = { at: V(0.22, 1.1, -0.06), axis: V(0.16, 1, -0.05), delay: 0.05, phase: 1.3 };
const WILT = { at: V(0.74, -0.72, 0.02), axis: V(0.32, -1, 0.35), delay: 0.3, phase: 3.3 };
const LEAVES = [
  { at: V(-0.06, -0.98, 0.0), dir: V(-0.75, 0.55, 0.25), droop: V(-0.3, -1, 0), len: 0.62 },
  { at: V(0.14, -0.55, -0.06), dir: V(0.55, 0.8, -0.1), droop: V(0.8, -0.3, 0), len: 0.58 },
  { at: V(0.06, -1.28, 0.03), dir: V(0.85, 0.35, 0.25), droop: V(0.2, -1, 0), len: 0.5 },
  { at: V(-0.04, 0.12, -0.1), dir: V(-0.5, 0.85, -0.15), droop: V(-1, -0.2, 0), len: 0.5 },
  { at: V(0.1, 0.42, -0.1), dir: V(0.6, 0.75, -0.2), droop: V(1, -0.3, 0), len: 0.42 },
];

export class Bouquet {
  constructor(shared, { quality = 1, seed = 11 } = {}) {
    const rng = createRandom(seed);
    this.root = new THREE.Group();
    this.root.name = 'bouquet';
    this.items = [];
    this.disposables = [];
    this.bounds = new THREE.Box3();

    const pointsMat = createPointsMaterial(shared, 1);
    const staticMat = createPointsMaterial(shared, 0);
    const hairMat = createLinesMaterial(shared, { sway: 1 });
    const streakMat = createLinesMaterial(shared, { slide: 0.04 });
    this.disposables.push(pointsMat, staticMat, hairMat, streakMat);

    const stemCloud = new PointBuilder(rng);
    const stemCurve = (from, via, bend) =>
      new THREE.CatmullRomCurve3([from, via, from.clone().lerp(BASE, 0.6).add(bend), BASE], false, 'centripetal');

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

    // --- open lilies
    for (const fl of FLOWERS) {
      const m = basis(fl.face, V(1, 0, 0));
      addItem(fl.at, m, (pts, hairs, mm) => addLilyHead(pts, hairs, mm, rng, quality, fl.delay), fl.phase, 1);
      const back = fl.at.clone().addScaledVector(fl.face.clone().normalize(), -0.06);
      addStem(
        stemCloud,
        stemCurve(back, back.clone().add(V(0.02, -0.22, -0.12)), V(fl.at.x * -0.25, 0, -0.05)),
        rng,
        quality,
        0.011,
        fl.delay,
      );
    }

    // --- bud
    addItem(BUD.at, basis(BUD.axis, V(1, 0, 0)), (pts, _h, mm) => addBud(pts, mm, rng, quality, BUD.delay), BUD.phase, 0.7);
    addStem(stemCloud, stemCurve(BUD.at.clone(), BUD.at.clone().add(V(-0.04, -0.4, 0)), V(0.05, 0, 0)), rng, quality, 0.01, BUD.delay);

    // --- wilted bloom on an arching stem
    addItem(WILT.at, basis(WILT.axis, V(0, 0, 1)), (pts, hairs, mm) => addWiltedHead(pts, hairs, mm, rng, quality, WILT.delay), WILT.phase, 0.6);
    addStem(
      stemCloud,
      new THREE.CatmullRomCurve3([WILT.at.clone(), V(0.7, -0.5, 0.0), V(0.42, -0.62, -0.02), V(0.12, -1.2, 0), BASE], false, 'centripetal'),
      rng,
      quality,
      0.009,
      WILT.delay,
    );

    // --- leaves and the blue tie
    for (const lf of LEAVES) {
      const m = basis(lf.dir, lf.droop).setPosition(lf.at);
      addLeaf(stemCloud, m, rng, quality, lf.len, 0.35);
    }
    addBand(stemCloud, BASE.clone().add(V(0, 0.08, 0)), rng, quality, 0.4);

    const sg = stemCloud.build();
    this.root.add(new THREE.Points(sg, staticMat));
    this.bounds.union(sg.boundingBox);
    this.disposables.push(sg);

    // --- light streaks
    const streaks = buildStreaks(rng, this.bounds, Math.round(1400 * Math.max(0.5, quality)));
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
    this.root.position.y = 0.034 * k * Math.sin(t * 0.42) + 0.006 * breath * k;
    this.root.rotation.y = 0.055 * k * Math.sin(t * 0.13);
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
