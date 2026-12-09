import * as THREE from 'three';
import { PointBuilder, LineBuilder } from '../lily/cloud.js';
import { createPointsMaterial, createLinesMaterial } from '../lily/materials.js';
import { buildStreaks } from '../lily/streaks.js';
import { createRandom } from '../lily/random.js';
import { breathing, sway } from '../lily/animation.js';
import { addIrisHead, addIrisBud, addSwordLeaf, addIrisStem, addTie } from './parts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Rotation whose local +Z points along `z`, local +X towards `xHint`. */
function basis(z, xHint) {
  const Z = z.clone().normalize();
  const X = xHint.clone().addScaledVector(Z, -xHint.dot(Z)).normalize();
  const Y = new THREE.Vector3().crossVectors(Z, X);
  return new THREE.Matrix4().makeBasis(X, Y, Z);
}

// Layout from the iris design board: three irises in a zig-zag on tall
// stems, a sheathed bud, a faded bloom bottom right, sword leaves fanning
// out from a gold tie.
const BASE = V(0.06, -1.22, 0);
const FLOWERS = [
  { at: V(-0.51, 0.95, 0.05), face: V(0.25, 0.12, 1), delay: 0.0, phase: 0.0 },
  { at: V(0.63, 0.52, 0.1), face: V(-0.3, 0.05, 1), delay: 0.12, phase: 2.1 },
  { at: V(-0.31, -0.17, 0.18), face: V(0.18, 0.2, 1), delay: 0.22, phase: 4.2 },
];
const BUD = { at: V(0.22, 0.75, -0.05), axis: V(0.08, 1, 0), delay: 0.05, phase: 1.3 };
const FADED = { at: V(0.79, -0.63, 0.05), face: V(0.35, -0.55, 0.8), delay: 0.3, phase: 3.3 };
const LEAF_TIPS = [
  { tip: V(-0.83, 0.33, -0.06), side: -1 },
  { tip: V(1.04, 0.03, -0.04), side: 1 },
  { tip: V(-0.98, -0.69, 0.06), side: -1 },
  { tip: V(1.19, -0.52, 0.05), side: 1 },
  { tip: V(-0.15, 0.59, -0.1), side: -1 },
];

export class IrisBouquet {
  constructor(shared, { quality = 1, seed = 7 } = {}) {
    const rng = createRandom(seed);
    this.root = new THREE.Group();
    this.root.name = 'iris-bouquet';
    this.items = [];
    this.disposables = [];
    this.bounds = new THREE.Box3();
    this.viewNudgeX = 0.05;

    const pointsMat = createPointsMaterial(shared, 1);
    const staticMat = createPointsMaterial(shared, 0);
    const hairMat = createLinesMaterial(shared, { sway: 1 });
    const streakMat = createLinesMaterial(shared, { slide: 0.04 });
    this.disposables.push(pointsMat, staticMat, hairMat, streakMat);

    const stemCloud = new PointBuilder(rng);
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

    // --- open irises
    for (const fl of FLOWERS) {
      addItem(fl.at, basis(fl.face, V(1, 0, 0)), (pts, hairs, m) => addIrisHead(pts, hairs, m, rng, quality, fl.delay), fl.phase, 1);
      const back = fl.at.clone().add(V(0, -0.04, -0.06));
      addIrisStem(stemCloud, stemCurve(back, V(fl.at.x * -0.15, 0, -0.04)), rng, quality, 0.012, fl.delay);
    }

    // --- bud
    addItem(BUD.at, basis(BUD.axis, V(1, 0, 0)), (pts, _h, m) => addIrisBud(pts, m, rng, quality, BUD.delay), BUD.phase, 0.7);
    addIrisStem(stemCloud, stemCurve(BUD.at.clone(), V(0.02, 0, 0)), rng, quality, 0.01, BUD.delay);

    // --- faded bloom on an arching stem
    addItem(
      FADED.at,
      basis(FADED.face, V(1, 0, 0)),
      (pts, hairs, m) => addIrisHead(pts, hairs, m, rng, quality * 0.8, FADED.delay, true),
      FADED.phase,
      0.6,
    );
    addIrisStem(
      stemCloud,
      new THREE.CatmullRomCurve3([FADED.at.clone().add(V(-0.02, 0.06, -0.03)), V(0.86, -0.36, 0), V(0.5, -0.5, -0.02), V(0.16, -0.95, 0), BASE], false, 'centripetal'),
      rng,
      quality,
      0.009,
      FADED.delay,
    );

    // --- sword leaves and the gold tie
    for (const lf of LEAF_TIPS) {
      const from = BASE.clone().add(V(lf.side * 0.02, 0.02, lf.tip.z * 0.3));
      const dir = lf.tip.clone().sub(from);
      const len = dir.length() * 0.97;
      // bend mostly towards the viewer so the flat side of the blade faces the camera
      const m = basis(dir, V(lf.side * 0.5, -0.2, 1)).setPosition(from);
      addSwordLeaf(stemCloud, m, rng, quality, len, 0.35);
    }
    addTie(stemCloud, BASE.clone().add(V(0, 0.09, 0)), rng, quality, 0.4);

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
    this.root.position.y = 0.05 * k * Math.sin(t * 0.42) + 0.006 * breath * k;
    this.root.rotation.y = 0.075 * k * Math.sin(t * 0.13);
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
