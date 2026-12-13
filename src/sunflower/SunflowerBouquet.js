import * as THREE from 'three';
import { PointBuilder, LineBuilder } from '../lily/cloud.js';
import { createPointsMaterial, createLinesMaterial } from '../lily/materials.js';
import { buildStreaks } from '../lily/streaks.js';
import { createRandom } from '../lily/random.js';
import { breathing, sway } from '../lily/animation.js';
import { addSunflowerHead, addSunflowerBud, addHeartLeaf, addSunStem, addTwine } from './parts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Rotation whose local +Z points along `z`, local +X towards `xHint`. */
function basis(z, xHint) {
  const Z = z.clone().normalize();
  const X = xHint.clone().addScaledVector(Z, -xHint.dot(Z)).normalize();
  const Y = new THREE.Vector3().crossVectors(Z, X);
  return new THREE.Matrix4().makeBasis(X, Y, Z);
}

// Layout from the sunflower design board: three heads at different angles,
// a closed bud at the top, one head turned away bottom right, broad heart
// leaves on the stems, tied with twine.
const BASE = V(0.06, -1.22, 0);
const FLOWERS = [
  { at: V(-0.53, 0.9, 0.05), face: V(0.1, 0.12, 1), scale: 1.08, delay: 0.0, phase: 0.0 },
  { at: V(0.68, 0.43, 0.1), face: V(-0.3, 0.75, 0.8), scale: 0.95, delay: 0.12, phase: 2.1 },
  { at: V(-0.34, -0.24, 0.18), face: V(0.25, 0.35, 1), scale: 0.9, delay: 0.22, phase: 4.2 },
  // turned away: we see the green back and the bracts
  { at: V(0.86, -0.56, 0.0), face: V(0.55, -0.25, -1), scale: 0.62, delay: 0.3, phase: 3.3 },
];
const BUD = { at: V(0.34, 1.15, -0.04), face: V(0.2, 0.45, 1), delay: 0.05, phase: 1.3 };
// leaves: which stem, where along it (0 = head, 1 = base), which side, length
const LEAVES = [
  { stem: 0, t: 0.45, dir: V(-1, 0.15, 0.35), len: 0.56 },
  { stem: 1, t: 0.5, dir: V(1, -0.05, 0.35), len: 0.54 },
  { stem: 2, t: 0.55, dir: V(-1, -0.2, 0.4), len: 0.5 },
  { stem: 1, t: 0.22, dir: V(1, 0.25, 0.2), len: 0.44 },
  { stem: 0, t: 0.2, dir: V(-1, 0.4, 0.2), len: 0.42 },
];

export class SunflowerBouquet {
  constructor(shared, { quality = 1, seed = 13 } = {}) {
    const rng = createRandom(seed);
    this.root = new THREE.Group();
    this.root.name = 'sunflower-bouquet';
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

    // --- heads
    const stems = [];
    for (const fl of FLOWERS) {
      const m = basis(fl.face, V(1, 0, 0)).multiply(new THREE.Matrix4().makeScale(fl.scale, fl.scale, fl.scale));
      addItem(fl.at, m, (pts, hairs, mm) => addSunflowerHead(pts, hairs, mm, rng, quality, fl.delay), fl.phase, 0.8);
      const back = fl.at.clone().add(fl.face.z < 0 ? V(-0.03, -0.02, 0.04) : V(0, -0.04, -0.07));
      const curve = stemCurve(back, V(fl.at.x * -0.15, 0, -0.04));
      stems.push(curve);
      addSunStem(stemCloud, stemHairs, curve, rng, quality, fl.face.z < 0 ? 0.011 : 0.014, fl.delay);
    }

    // --- bud
    addItem(BUD.at, basis(BUD.face, V(1, 0, 0)), (pts, _h, m) => addSunflowerBud(pts, m, rng, quality, BUD.delay), BUD.phase, 0.9);
    addSunStem(stemCloud, stemHairs, stemCurve(BUD.at.clone().add(V(0, -0.05, -0.04)), V(0.03, 0, 0)), rng, quality, 0.01, BUD.delay);

    // --- heart leaves on short petioles, flat side towards the camera
    for (const lf of LEAVES) {
      const from = stems[lf.stem].getPointAt(lf.t);
      const m = basis(lf.dir, V(0, 0.2, 1)).setPosition(from);
      addHeartLeaf(stemCloud, m, rng, quality, lf.len, 0.35);
    }
    addTwine(stemCloud, BASE.clone().add(V(0, 0.09, 0)), rng, quality, 0.4);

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
