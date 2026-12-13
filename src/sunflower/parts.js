import * as THREE from 'three';
import { PETAL_DEFAULTS } from '../lily/petalGeometry.js';
import { sampleCurveTube } from '../lily/cloud.js';
import { addPetal, emitPoint, frame, randomUnit, DOT } from '../lily/parts.js';
import { SUN, SUN_GREEN, TWINE } from './palette.js';

/**
 * Sunflower parts, drawn as stippled point clouds. The rays and bracts use
 * the same petal generator as every other flower; the disc is new: each
 * floret is placed on the golden-angle spiral. Local frame: +Z faces out.
 */

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 137.5°

const P = new THREE.Vector3();
const N = new THREE.Vector3();
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const D = new THREE.Vector3();
const C0 = new THREE.Color();

/* ----------------------------------------------------------------- colours */

function rayColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(SUN.umber).lerp(SUN.gold, smooth(0.0, 0.25, u));
  out.lerp(SUN.yellow, smooth(0.2, 0.7, u));
  out.lerp(SUN.light, smooth(0.75, 1, u) * 0.35 + smooth(0.75, 1, av) * 0.2);
  // fine parallel veins along the ray
  const vv = v * 4 + 0.15 * Math.sin(u * 9 + seed);
  out.multiplyScalar(1 - 0.18 * (1 - smooth(0.05, 0.2, Math.abs(vv - Math.round(vv)))) * smooth(0.1, 0.3, u));
  out.lerp(SUN.rim, smooth(0.9, 1, av + (rng() - 0.5) * 0.08) * 0.15);
  return out.multiplyScalar(0.7 + 0.36 * rng());
}

function backRayColor(out, u, v, seed, rng) {
  rayColor(out, u, v, seed, rng);
  return out.lerp(SUN.gold, 0.35).multiplyScalar(0.82);
}

function bractColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(SUN_GREEN.deep).lerp(SUN_GREEN.mid, smooth(0, 0.5, u) * 0.8 + 0.2);
  out.lerp(SUN_GREEN.light, smooth(0.5, 1, av) * 0.3 + smooth(0.7, 1, u) * 0.25);
  if (av < 0.06) out.lerp(SUN_GREEN.pale, 0.3);
  return out.multiplyScalar(0.72 + 0.4 * rng());
}

function leafColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(SUN_GREEN.deep).lerp(SUN_GREEN.mid, smooth(0, 0.3, u) * 0.8 + 0.2);
  out.lerp(SUN_GREEN.light, smooth(0.5, 1, av) * 0.3);
  // midrib and a few side veins running towards the margin
  if (av < 0.035) out.lerp(SUN_GREEN.pale, 0.55);
  const side = u * 5 - av * 1.4;
  if (u > 0.1 && u < 0.85 && Math.abs(side - Math.round(side)) < 0.05) out.lerp(SUN_GREEN.pale, 0.3);
  return out.multiplyScalar(0.72 + 0.45 * rng());
}

/* ------------------------------------------------------------------- head */

/**
 * Two whorls of golden rays around a disc of florets on the golden-angle
 * spiral, with green bracts and a green back behind it.
 */
export function addSunflowerHead(cloud, hairs, matrix, rng, quality, delay = 0) {
  const turn = (a) => new THREE.Matrix4().multiplyMatrices(matrix, new THREE.Matrix4().makeRotationZ(a));
  const seed = () => Math.floor(rng() * 1000);
  const R = 0.17;
  const a0 = rng() * Math.PI * 2;
  const nr = 15;

  // bracts: pointed green leaflets behind the rays
  for (let i = 0; i < 20; i++) {
    const a = a0 + (i / 20) * Math.PI * 2 + 0.1;
    addPetal(
      cloud,
      null,
      frame(turn(a)),
      {
        ...PETAL_DEFAULTS,
        length: 0.12 + 0.03 * rng(),
        width: 0.032,
        widthPeak: 0.35,
        baseWidth: 0.6,
        tipPower: 1.4,
        baseAngle: 1.75,
        tipAngle: 1.95 + rng() * 0.3,
        bendPower: 1.3,
        cupBase: 0.2,
        reflex: 0,
        channel: 0.004,
        ruffle: 0,
        edgeNoise: 0.02,
        baseOffset: R * 0.75,
        zOffset: -0.035,
        seed: seed(),
      },
      bractColor,
      rng,
      { density: 60000 * quality, delay: delay + rng() * 0.05 },
    );
  }

  // the green back of the head, so it reads as solid from behind
  const f = frame(matrix);
  for (let i = 0; i < 5200 * quality; i++) {
    const r = R * 1.02 * Math.sqrt(rng());
    const th = rng() * Math.PI * 2;
    const q = r / R;
    P.set(Math.cos(th) * r, Math.sin(th) * r, -0.012 - 0.03 * (1 - q * q));
    N.set(Math.cos(th) * q * 0.6, Math.sin(th) * q * 0.6, -1).normalize();
    C0.copy(SUN_GREEN.mid).lerp(SUN_GREEN.deep, rng() * 0.6).multiplyScalar(0.7 + 0.4 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * (0.9 + 0.4 * rng()), 0, delay + rng() * 0.2);
  }

  // rays: back whorl first, then the front whorl offset by half a ray
  for (const whorl of [0, 1]) {
    for (let i = 0; i < nr; i++) {
      const a = a0 + ((i + whorl * 0.5) / nr) * Math.PI * 2 + (rng() - 0.5) * 0.08;
      const params = {
        ...PETAL_DEFAULTS,
        length: (whorl ? 0.4 : 0.43) * (0.88 + 0.22 * rng()),
        width: 0.068 + 0.01 * rng(),
        widthPeak: 0.42,
        baseWidth: 0.35,
        tipPower: 0.85,
        baseAngle: 1.42,
        tipAngle: 1.5 + rng() * 0.2,
        bendPower: 1.5,
        sweep: (rng() - 0.5) * 0.2,
        twist: (rng() - 0.5) * 0.25,
        cupBase: 0.15,
        reflex: 0.15,
        channel: 0.006,
        channelWidth: 0.012,
        ruffle: 0.002,
        ruffleFreq: 7,
        edgeNoise: 0.0,
        baseOffset: R * 0.88,
        zOffset: whorl ? 0.004 : -0.01,
        seed: seed(),
      };
      addPetal(cloud, null, frame(turn(a)), params, whorl ? rayColor : backRayColor, rng, {
        density: 70000 * quality,
        delay: delay + 0.1 + whorl * 0.05 + rng() * 0.08,
      });
    }
  }

  // disc florets on the golden-angle spiral, a low dome; they appear from the centre outwards
  const n = Math.round(1400 * quality);
  for (let i = 1; i <= n; i++) {
    const t = Math.sqrt(i / n);
    const r = R * 0.97 * t;
    const th = i * GOLDEN;
    const z = 0.028 * (1 - t * t) + 0.004;
    N.set(Math.cos(th) * t * 0.5, Math.sin(th) * t * 0.5, 1).normalize();
    const ring = smooth(0.78, 0.86, t);
    C0.copy(SUN.inner).lerp(SUN.mid, smooth(0.18, 0.32, t)).lerp(SUN.disc, smooth(0.35, 0.7, t) * 0.6).lerp(SUN.floret, ring);
    C0.multiplyScalar(0.75 + 0.45 * rng());
    const d = delay + 0.15 + t * 0.35 + rng() * 0.05;
    P.set(Math.cos(th) * r, Math.sin(th) * r, z);
    emitPoint(cloud, f, P, N, C0, DOT * (1.25 + 0.4 * t + ring * 0.3), t, d);
    // a lighter cap on each floret gives the spiral its texture
    P.addScaledVector(N, 0.003);
    C0.multiplyScalar(1.35);
    emitPoint(cloud, f, P, N, C0, DOT * 0.7, t, d);
    if (ring > 0.5 && rng() > 0.45) {
      // open florets: a tiny tuft and pollen grains
      A.copy(P).applyMatrix4(f.m);
      B.copy(randomUnit(rng, D)).multiplyScalar(0.5).add(N).normalize().multiplyScalar(0.012 + 0.01 * rng()).add(P).applyMatrix4(f.m);
      hairs.add(A, B, SUN.floret, 0.9, SUN.pollen, 0.9, d + 0.1);
      P.addScaledVector(N, 0.004);
      emitPoint(cloud, f, P, N, SUN.pollen, DOT * 0.75, t, d + 0.1);
    }
  }
}

/* --------------------------------------------------------------------- bud */

/** A closed bud: a green ball wrapped in pointed bracts, a little yellow showing. */
export function addSunflowerBud(cloud, matrix, rng, quality, delay = 0) {
  const turn = (a) => new THREE.Matrix4().multiplyMatrices(matrix, new THREE.Matrix4().makeRotationZ(a));
  const f = frame(matrix);
  const R = 0.07;
  for (let i = 0; i < 6000 * quality; i++) {
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(1 - 2 * rng());
    N.set(Math.sin(ph) * Math.cos(th), Math.sin(ph) * Math.sin(th), Math.cos(ph));
    P.set(N.x * R, N.y * R, N.z * R * 0.75);
    const peek = 1 - smooth(0.25, 0.4, ph);
    C0.copy(SUN_GREEN.mid).lerp(SUN_GREEN.light, smooth(0.4, 1.2, ph) * 0.3).lerp(SUN.yellow, peek);
    C0.multiplyScalar(0.72 + 0.4 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * (0.9 + 0.4 * rng()), 0, delay + rng() * 0.3);
  }
  for (let i = 0; i < 16; i++) {
    addPetal(
      cloud,
      null,
      frame(turn((i / 16) * Math.PI * 2)),
      {
        ...PETAL_DEFAULTS,
        length: 0.07 + 0.02 * rng(),
        width: 0.018,
        widthPeak: 0.3,
        baseWidth: 0.7,
        tipPower: 1.4,
        baseAngle: 0.5,
        tipAngle: 1.3,
        bendPower: 1.2,
        cupBase: 0.2,
        reflex: 0,
        channel: 0.002,
        ruffle: 0,
        edgeNoise: 0.02,
        baseOffset: R * 0.45,
        zOffset: R * 0.45,
        seed: Math.floor(rng() * 1000),
      },
      bractColor,
      rng,
      { density: 60000 * quality, delay: delay + 0.1 },
    );
  }
}

/* -------------------------------------------------------------- heart leaf */

export function addHeartLeaf(cloud, matrix, rng, quality, length, delay = 0) {
  addPetal(
    cloud,
    null,
    frame(matrix),
    {
      ...PETAL_DEFAULTS,
      length,
      width: length * 0.42,
      widthPeak: 0.3,
      baseWidth: 0.55,
      tipPower: 1.1,
      baseAngle: 0.1,
      tipAngle: 0.5 + rng() * 0.3,
      bendPower: 1.5,
      sweep: (rng() - 0.5) * 0.3,
      twist: (rng() - 0.5) * 0.5,
      cupBase: -0.15,
      reflex: 0.1,
      channel: 0.008,
      channelWidth: 0.015,
      ruffle: 0.01,
      ruffleFreq: 30,
      edgeNoise: 0.05,
      baseOffset: 0,
      seed: Math.floor(rng() * 1000),
    },
    leafColor,
    rng,
    { density: 55000 * quality, delay },
  );
}

/* -------------------------------------------------------------- stem, tie */

/** Thick hairy stem. */
export function addSunStem(cloud, hairs, curve, rng, quality, radius = 0.014, delay = 0) {
  const f = frame(new THREE.Matrix4());
  sampleCurveTube(curve, (t) => radius * (0.85 + 0.3 * t), 0.0042 / Math.sqrt(quality), rng, (p, n, t) => {
    C0.copy(SUN_GREEN.mid).lerp(SUN_GREEN.deep, rng() * 0.5).multiplyScalar(0.8 + 0.4 * rng());
    emitPoint(cloud, f, p, n, C0, DOT * (0.8 + 0.4 * rng()), 0, delay + (1 - t) * 0.3);
  });
  const count = Math.round(curve.getLength() * 110 * quality);
  const T = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const t = 0.03 + 0.94 * rng();
    curve.getPointAt(t, P);
    curve.getTangentAt(t, T);
    randomUnit(rng, N);
    N.addScaledVector(T, -N.dot(T)).normalize();
    A.copy(P).addScaledVector(N, radius);
    B.copy(A).addScaledVector(N, 0.01 + 0.016 * rng()).addScaledVector(T, 0.006);
    hairs.add(A, B, SUN_GREEN.pale, 0.7, SUN_GREEN.hair, 0.15, delay + 0.3 + (1 - t) * 0.3);
  }
}

export function addTwine(cloud, center, rng, quality, delay = 0) {
  const f = frame(new THREE.Matrix4());
  for (let k = 0; k < 900 * quality; k++) {
    const a = rng() * Math.PI * 2;
    const y = (rng() - 0.5) * 0.035;
    N.set(Math.cos(a), 0, Math.sin(a));
    P.set(center.x + N.x * 0.045, center.y + y, center.z + N.z * 0.045);
    C0.copy(TWINE).multiplyScalar(0.7 + 0.4 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * 1.1, 0, delay);
  }
}
