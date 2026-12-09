import * as THREE from 'three';
import { PETAL_DEFAULTS, createPetalGeometry, updatePetalGeometry } from '../lily/petalGeometry.js';
import { sampleGrid, sampleCurveTube } from '../lily/cloud.js';
import { addPetal, emitPoint, frame, randomUnit, DOT } from '../lily/parts.js';
import { IRIS, IRIS_FADED, IRIS_GREEN, TIE } from './palette.js';

/**
 * Iris parts, drawn as stippled point clouds with the same petal generator
 * as the lily. Local frame of a head: +Z faces the viewer, +Y is up, so the
 * three standards point up and the three falls hang down.
 */

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const veinMask = (v, u, freq, seed) => {
  const vv = v * freq + 0.6 * Math.sin(u * 9 + seed);
  return 1 - smooth(0.05, 0.15, Math.abs(vv - Math.round(vv)));
};

const P = new THREE.Vector3();
const N = new THREE.Vector3();
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const C0 = new THREE.Color();
const C1 = new THREE.Color();

/* ----------------------------------------------------------------- colours */

function fallColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(IRIS.deep).lerp(IRIS.violet, smooth(0.04, 0.42, u));
  out.lerp(IRIS.blue, smooth(0.55, 1, u) * 0.55 + smooth(0.6, 1, av) * 0.25);

  // white signal patch at the base, crossed by veins
  const sw = 0.44 * (1 - smooth(0.18, 0.5, u));
  const sig = (1 - smooth(sw * 0.65, sw, av)) * smooth(0.02, 0.06, u);
  if (sig > 0.01) out.lerp(IRIS.signal, sig * 0.9);
  if (u < 0.8) out.lerp(IRIS.vein, veinMask(v, u, 8, seed) * (1 - smooth(0.45, 0.8, u)) * (0.5 + 0.45 * sig));

  // golden beard base down the midline
  const bw = 0.09 * (1 - smooth(0.32, 0.46, u));
  if (av < bw && u > 0.03) out.lerp(C1.copy(IRIS.beard).lerp(IRIS.beardDeep, rng() * 0.5), 0.9);

  out.lerp(IRIS.rim, smooth(0.86, 1, av + (rng() - 0.5) * 0.08) * 0.6);
  return out.multiplyScalar(0.78 + 0.4 * rng());
}

function standardColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(IRIS.violet).lerp(IRIS.blue, smooth(0.06, 0.5, u));
  out.lerp(IRIS.light, smooth(0.55, 1, u) * 0.45 + smooth(0.7, 1, av) * 0.2);
  if (u < 0.75) out.lerp(IRIS.violet, veinMask(v, u, 6, seed) * 0.35 * (1 - smooth(0.3, 0.75, u)));
  if (av < 0.03 && u > 0.15 && u < 0.85) out.multiplyScalar(0.8);
  out.lerp(IRIS.rim, smooth(0.86, 1, av + (rng() - 0.5) * 0.08) * 0.7);
  return out.multiplyScalar(0.78 + 0.4 * rng());
}

function styleColor(out, u, v, seed, rng) {
  out.copy(IRIS.blue).lerp(IRIS.light, 0.35 + smooth(0.4, 1, u) * 0.3);
  if (Math.abs(v) < 0.12) out.lerp(IRIS.violet, 0.4);
  out.lerp(IRIS.rim, smooth(0.8, 1, Math.abs(v)) * 0.4);
  return out.multiplyScalar(0.62 + 0.3 * rng());
}

function fadedColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(IRIS_FADED.base).lerp(IRIS_FADED.pale, 0.25 + smooth(0.3, 1, av) * 0.5);
  out.lerp(IRIS_FADED.brown, smooth(0.7, 1, u) * 0.5);
  if (rng() > 0.93) out.lerp(IRIS_FADED.brown, 0.7);
  return out.multiplyScalar(0.7 + 0.4 * rng());
}

function swordColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(IRIS_GREEN.deep).lerp(IRIS_GREEN.mid, smooth(0, 0.35, u) * 0.8 + 0.2);
  out.lerp(IRIS_GREEN.light, smooth(0.5, 1, av) * 0.35 + smooth(0.6, 1, u) * 0.2);
  if (av < 0.07) out.lerp(IRIS_GREEN.pale, 0.45);
  return out.multiplyScalar(0.75 + 0.45 * rng());
}

/* ------------------------------------------------------------------- beard */

/** Dense golden hairs standing up from the midline of a fall. */
function addBeard(cloud, hairs, f, params, rng, quality, delay) {
  const geo = createPetalGeometry(110, 36);
  updatePetalGeometry(geo, params);
  sampleGrid(geo, 110000 * quality, rng, (p, n, u, v) => {
    if (u < 0.03 || u > 0.5) return;
    const reach = 0.13 * (1 - smooth(0.34, 0.5, u));
    if (Math.abs(v) > reach) return;
    N.copy(n);
    if (N.z < 0) N.negate();
    // a few raised dots for body, then a hair
    C0.copy(IRIS.beard).lerp(IRIS.beardDeep, rng() * 0.6).multiplyScalar(0.85 + 0.35 * rng());
    P.copy(p).addScaledVector(N, 0.004 + rng() * 0.006);
    emitPoint(cloud, f, P, N, C0, DOT * (1.2 + 0.6 * rng()), u, delay + 0.35 + rng() * 0.15);
    if (rng() > 0.55) return; // dots everywhere, hairs on about half
    const len = 0.016 + 0.03 * Math.pow(rng(), 1.3);
    randomUnit(rng, B).multiplyScalar(0.7);
    B.add(N).normalize();
    A.copy(p).applyMatrix4(f.m);
    B.multiplyScalar(len).add(p).applyMatrix4(f.m);
    hairs.add(A, B, C1.copy(IRIS.beard).lerp(IRIS.beardDeep, rng() * 0.4), 1, IRIS.beardTip, 0.9, delay + 0.4 + rng() * 0.2);
  });
  geo.dispose();
}

/* ------------------------------------------------------------------- head */

export function addIrisHead(cloud, hairs, matrix, rng, quality, delay = 0, faded = false) {
  const turn = (a) => new THREE.Matrix4().multiplyMatrices(matrix, new THREE.Matrix4().makeRotationZ(a));
  const seed = () => Math.floor(rng() * 1000);
  const hairOpts = (d) =>
    faded
      ? { density: 55000 * quality, delay: d, hairColor: IRIS_FADED.hair, hairAlpha: 0.45, hairLength: 0.5, hairsPerStep: 1 }
      : { density: 80000 * quality, delay: d, hairColor: IRIS.hair, hairAlpha: 0.7, hairLength: 0.55, hairsPerStep: 1 };

  // standards: upright, cupped, heavily ruffled; the middle one sits behind
  for (const j of [0, -1, 1]) {
    const params = {
      ...PETAL_DEFAULTS,
      length: (faded ? 0.34 : 0.6) * (0.94 + 0.12 * rng()),
      width: faded ? 0.08 : 0.2,
      widthPeak: 0.62,
      baseWidth: 0.12,
      tipPower: 0.55,
      baseAngle: 1.25 + (rng() - 0.5) * 0.1,
      tipAngle: faded ? 0.35 : 0.8,
      bendPower: 1.5,
      sweep: -j * 0.45,
      twist: (rng() - 0.5) * 0.4,
      cupBase: 0.9,
      reflex: -0.5,
      channel: 0.012,
      channelWidth: 0.025,
      ruffle: faded ? 0.06 : 0.045,
      ruffleFreq: 16 + rng() * 6,
      rufflePhase: rng() * 6,
      edgeNoise: faded ? 0.12 : 0.05,
      baseOffset: 0.02,
      zOffset: -0.015,
      seed: seed(),
    };
    const a = Math.PI / 2 + j * 0.62 + (rng() - 0.5) * 0.1;
    addPetal(cloud, hairs, frame(turn(a)), params, faded ? fadedColor : standardColor, rng, hairOpts(delay + 0.05 + rng() * 0.08));
  }

  // falls: flare out, then hang down
  for (const j of [-1, 1, 0]) {
    const params = {
      ...PETAL_DEFAULTS,
      length: (faded ? 0.42 : 0.66) * (j === 0 ? 0.9 : 1) * (0.94 + 0.12 * rng()),
      width: faded ? 0.1 : 0.24,
      widthPeak: 0.66,
      baseWidth: 0.12,
      tipPower: 0.6,
      baseAngle: 1.05,
      tipAngle: faded ? 2.6 : 1.85,
      bendPower: 1.3,
      sweep: -j * 0.6,
      twist: (rng() - 0.5) * 0.3,
      cupBase: 0.25,
      reflex: faded ? -0.4 : 0.2,
      channel: 0.025,
      channelWidth: 0.03,
      ruffle: faded ? 0.05 : 0.035,
      ruffleFreq: 14 + rng() * 5,
      rufflePhase: rng() * 6,
      edgeNoise: faded ? 0.14 : 0.05,
      baseOffset: 0.02,
      zOffset: 0.01,
      seed: seed(),
    };
    const a = -Math.PI / 2 + j * 1.15 + (rng() - 0.5) * 0.08;
    const f = frame(turn(a));
    addPetal(cloud, hairs, f, params, faded ? fadedColor : fallColor, rng, hairOpts(delay + rng() * 0.08));
    if (!faded) {
      addBeard(cloud, hairs, f, params, rng, quality, delay);
      // style arm lying over the base of the fall
      const style = {
        ...PETAL_DEFAULTS,
        length: j === 0 ? 0.2 : 0.25,
        width: 0.045,
        widthPeak: 0.72,
        baseWidth: 0.4,
        tipPower: 0.7,
        baseAngle: 0.95,
        tipAngle: 1.35,
        bendPower: 1.4,
        sweep: -j * 0.25,
        cupBase: -0.4,
        reflex: 0.2,
        channel: 0.008,
        ruffle: 0.012,
        ruffleFreq: 12,
        edgeNoise: 0.03,
        baseOffset: 0.01,
        zOffset: 0.035,
        seed: seed(),
      };
      addPetal(cloud, null, f, style, styleColor, rng, { density: 80000 * quality, delay: delay + 0.25 });
    }
  }
}

/* --------------------------------------------------------------------- bud */

/** Slim bud in a green sheath, violet petals peeking out at the top. */
export function addIrisBud(cloud, matrix, rng, quality, delay = 0) {
  const f = frame(matrix);
  const len = 0.62;
  const rMax = 0.058;
  const count = Math.round(9000 * quality);
  for (let k = 0; k < count; k++) {
    const t = rng();
    const th = rng() * Math.PI * 2;
    const r = rMax * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.7))), 0.9) * (1 + 0.08 * Math.cos(2 * th));
    if (rng() * rMax * 1.1 > r) continue;
    const bend = 0.05 * t * t;
    P.set(Math.cos(th) * r + bend, Math.sin(th) * r, t * len);
    N.set(Math.cos(th), Math.sin(th), -0.3 * Math.cos(Math.PI * t)).normalize();
    // the sheath opens on the front: violet shows through above half height
    const open = smooth(0.45, 0.7, t) * smooth(0.2, 0.75, Math.cos(th - 0.4));
    C0.copy(IRIS_GREEN.mid).lerp(IRIS_GREEN.light, smooth(0.1, 0.6, t) * 0.6);
    C0.lerp(C1.copy(IRIS.violet).lerp(IRIS.blue, rng() * 0.6), open);
    C0.multiplyScalar(0.75 + 0.45 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * (0.8 + 0.5 * rng()), 0, delay + t * 0.3 + rng() * 0.2);
  }
}

/* ------------------------------------------------------------ sword leaves */

export function addSwordLeaf(cloud, matrix, rng, quality, length, delay = 0) {
  addPetal(
    cloud,
    null,
    frame(matrix),
    {
      ...PETAL_DEFAULTS,
      length,
      width: 0.095,
      widthPeak: 0.35,
      baseWidth: 0.5,
      tipPower: 1.4,
      baseAngle: 0.04,
      tipAngle: 0.3 + rng() * 0.2,
      bendPower: 1.7,
      sweep: (rng() - 0.5) * 0.15,
      twist: (rng() - 0.5) * 0.3,
      cupBase: 0.15,
      reflex: 0,
      channel: 0.006,
      channelWidth: 0.01,
      ruffle: 0,
      edgeNoise: 0.01,
      baseOffset: 0,
      seed: Math.floor(rng() * 1000),
    },
    swordColor,
    rng,
    { density: 55000 * quality, delay },
  );
}

/* -------------------------------------------------------------- stem, tie */

export function addIrisStem(cloud, curve, rng, quality, radius = 0.011, delay = 0) {
  const f = frame(new THREE.Matrix4());
  sampleCurveTube(curve, (t) => radius * (0.85 + 0.3 * t), 0.0042 / Math.sqrt(quality), rng, (p, n, t) => {
    C0.copy(IRIS_GREEN.mid).lerp(IRIS_GREEN.deep, rng() * 0.5).multiplyScalar(0.8 + 0.4 * rng());
    emitPoint(cloud, f, p, n, C0, DOT * (0.8 + 0.4 * rng()), 0, delay + (1 - t) * 0.3);
  });
}

export function addTie(cloud, center, rng, quality, delay = 0) {
  const f = frame(new THREE.Matrix4());
  for (let k = 0; k < 900 * quality; k++) {
    const a = rng() * Math.PI * 2;
    const y = (rng() - 0.5) * 0.035;
    N.set(Math.cos(a), 0, Math.sin(a));
    P.set(center.x + N.x * 0.04, center.y + y, center.z + N.z * 0.04);
    C0.copy(TIE).lerp(IRIS.beardDeep, rng() * 0.4).multiplyScalar(0.8 + 0.4 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * 1.1, 0, delay);
  }
}
