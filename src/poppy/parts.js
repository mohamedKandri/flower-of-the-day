import * as THREE from 'three';
import { PETAL_DEFAULTS, createPetalGeometry, updatePetalGeometry } from '../lily/petalGeometry.js';
import { sampleGrid, sampleCurveTube } from '../lily/cloud.js';
import { addPetal, emitPoint, frame, randomUnit, DOT } from '../lily/parts.js';
import { POPPY, POPPY_GREEN, RAFFIA } from './palette.js';

/**
 * Poppy parts, drawn as stippled point clouds with the same petal generator
 * as the lily and the iris. Local frame of a head: +Z faces the viewer.
 */

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// thin wobbly radial threads across a petal: the crinkles of crepe paper
const thread = (v, u, freq, seed) => {
  const vv = v * freq + 0.35 * Math.sin(u * 23 + seed) + 0.15 * Math.sin(u * 61 + seed * 2.3);
  return 1 - smooth(0.04, 0.13, Math.abs(vv - Math.round(vv)));
};

const P = new THREE.Vector3();
const N = new THREE.Vector3();
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const D = new THREE.Vector3();
const C0 = new THREE.Color();
const C1 = new THREE.Color();

/* ----------------------------------------------------------------- colours */

function petalColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(POPPY.deep).lerp(POPPY.crimson, smooth(0.0, 0.3, u));
  out.lerp(POPPY.scarlet, smooth(0.25, 0.75, u) * 0.85);
  out.lerp(POPPY.light, smooth(0.75, 1, u) * 0.3 + smooth(0.8, 1, av) * 0.15);

  // crinkles: darker creases and lighter ridges, fading out near the rim
  const fade = smooth(0.08, 0.2, u) * (1 - smooth(0.85, 1, u) * 0.6);
  out.multiplyScalar(1 - 0.32 * thread(v, u, 9, seed) * fade);
  out.lerp(POPPY.light, 0.28 * thread(v + 0.055, u, 9, seed + 1.7) * fade);

  // black blotch at the base, with a soft ragged edge
  const reach = 0.4 * (1 - 0.45 * av * av) + 0.03 * Math.sin(v * 9 + seed);
  out.lerp(POPPY.blotch, (1 - smooth(reach - 0.06, reach, u)) * 0.96);

  out.lerp(POPPY.rim, smooth(0.92, 1, av + (rng() - 0.5) * 0.08) * 0.12);
  return out.multiplyScalar(0.62 + 0.36 * rng());
}

function leafColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(POPPY_GREEN.deep).lerp(POPPY_GREEN.mid, smooth(0, 0.35, u) * 0.8 + 0.2);
  out.lerp(POPPY_GREEN.light, smooth(0.4, 1, av) * 0.35);
  if (av < 0.05) out.lerp(POPPY_GREEN.pale, 0.5);
  return out.multiplyScalar(0.75 + 0.45 * rng());
}

/* ------------------------------------------------------------------- head */

/** Four crinkled petals in a shallow cup around stamens and a seed pod. */
export function addPoppyHead(cloud, hairs, matrix, rng, quality, delay = 0) {
  const turn = (a) => new THREE.Matrix4().multiplyMatrices(matrix, new THREE.Matrix4().makeRotationZ(a));
  const seed = () => Math.floor(rng() * 1000);
  const a0 = rng() * Math.PI;

  // two outer petals first (they sit lower), then the two inner ones
  for (const [k, outer] of [[0, true], [2, true], [1, false], [3, false]]) {
    const params = {
      ...PETAL_DEFAULTS,
      length: (outer ? 0.5 : 0.45) * (0.94 + 0.12 * rng()),
      width: outer ? 0.33 : 0.29,
      widthPeak: 0.56,
      baseWidth: 0.18,
      tipPower: 0.5,
      baseAngle: outer ? 0.85 : 0.62,
      tipAngle: outer ? 1.5 : 1.3,
      bendPower: 1.25,
      sweep: (rng() - 0.5) * 0.25,
      twist: (rng() - 0.5) * 0.3,
      cupBase: outer ? 0.35 : 0.5,
      reflex: -0.12,
      channel: 0.004,
      channelWidth: 0.04,
      ruffle: 0.014,
      ruffleFreq: 11 + rng() * 5,
      rufflePhase: rng() * 6,
      edgeNoise: 0.06,
      baseOffset: 0.02,
      zOffset: outer ? -0.01 : 0.006,
      seed: seed(),
    };
    const a = a0 + (k * Math.PI) / 2 + (rng() - 0.5) * 0.2;
    addPetal(cloud, null, frame(turn(a)), params, petalColor, rng, { density: 72000 * quality, delay: delay + (outer ? 0 : 0.06) + rng() * 0.06 });
  }

  const f = frame(matrix);

  // seed pod: a short dome with a flat violet crown and dark stigma rays
  const podR = 0.05;
  const podCount = Math.round(4200 * quality);
  for (let i = 0; i < podCount; i++) {
    const th = rng() * Math.PI * 2;
    const t = rng();
    const r = podR * Math.pow(Math.sin(Math.PI * (0.15 + 0.7 * t)), 0.6);
    P.set(Math.cos(th) * r, Math.sin(th) * r, 0.02 + t * 0.06);
    N.set(Math.cos(th), Math.sin(th), 0.4).normalize();
    C0.copy(POPPY.pod).lerp(POPPY.podLight, t * 0.6).multiplyScalar(0.75 + 0.4 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * (0.8 + 0.4 * rng()), 0.1, delay + 0.3 + rng() * 0.2);
  }
  const crownCount = Math.round(2600 * quality);
  const rays = 9;
  for (let i = 0; i < crownCount; i++) {
    const th = rng() * Math.PI * 2;
    const r = podR * 0.95 * Math.sqrt(rng());
    P.set(Math.cos(th) * r, Math.sin(th) * r, 0.082);
    N.set(0, 0, 1);
    const ray = smooth(0.8, 0.95, Math.abs(((th / (Math.PI * 2)) * rays) % 1 - 0.5) * 2) * smooth(0.1, 0.3, r / podR);
    C0.copy(POPPY.podLight).lerp(POPPY.crown, 0.55).lerp(POPPY.ray, ray * 0.9).multiplyScalar(0.8 + 0.35 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * (0.8 + 0.4 * rng()), 0.1, delay + 0.35 + rng() * 0.2);
  }

  // stamens: dark filaments fanning out of the base of the pod, anthers at the tips
  const ns = Math.round(150 * Math.max(0.6, quality));
  for (let i = 0; i < ns; i++) {
    const th = rng() * Math.PI * 2;
    const r1 = podR * 1.02;
    const r2 = podR * (1.7 + 0.9 * rng());
    const z2 = 0.05 + 0.05 * rng();
    const ja = th + (rng() - 0.5) * 0.3;
    A.set(Math.cos(th) * r1, Math.sin(th) * r1, 0.025).applyMatrix4(f.m);
    P.set(Math.cos(ja) * r2, Math.sin(ja) * r2, z2);
    B.copy(P).applyMatrix4(f.m);
    hairs.add(A, B, POPPY.stamen, 0.95, C1.copy(POPPY.stamen).lerp(POPPY.anther, 0.5), 1, delay + 0.4 + rng() * 0.2);
    // anther: a small clump of dark violet dots, a few pale pollen grains
    for (let d = 0; d < 7; d++) {
      N.set(Math.cos(ja), Math.sin(ja), 0.6).normalize();
      A.copy(P).add(randomUnit(rng, B).multiplyScalar(0.006));
      const pollen = rng() > 0.78;
      C0.copy(pollen ? POPPY.pollen : POPPY.anther).multiplyScalar(0.8 + 0.4 * rng());
      emitPoint(cloud, f, A, N, C0, DOT * (pollen ? 0.8 : 1.15), 0.2, delay + 0.45 + rng() * 0.2);
    }
  }
}

/* --------------------------------------------------------------------- bud */

/** Hairy nodding bud along local +Z (from its stem downwards), scarlet showing at the split. */
export function addPoppyBud(cloud, hairs, matrix, rng, quality, delay = 0) {
  const f = frame(matrix);
  const len = 0.19;
  const rMax = 0.056;
  const count = Math.round(7000 * quality);
  for (let k = 0; k < count; k++) {
    const t = rng();
    const th = rng() * Math.PI * 2;
    const r = rMax * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.85))), 0.75);
    if (rng() * rMax * 1.1 > r) continue;
    P.set(Math.cos(th) * r, Math.sin(th) * r, t * len);
    N.set(Math.cos(th), Math.sin(th), -0.4 * Math.cos(Math.PI * t)).normalize();
    // the two sepals part along a seam on the front
    const seam = (1 - smooth(0.12, 0.3, Math.abs(th - Math.PI / 2 - 0.3))) * smooth(0.15, 0.35, t) * (1 - smooth(0.8, 0.95, t));
    C0.copy(POPPY_GREEN.mid).lerp(POPPY_GREEN.light, smooth(0.2, 0.8, t) * 0.5);
    C0.lerp(C1.copy(POPPY.scarlet).lerp(POPPY.crimson, rng() * 0.5), seam);
    C0.multiplyScalar(0.75 + 0.45 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * (0.8 + 0.5 * rng()), 0, delay + t * 0.3 + rng() * 0.2);
    if (hairs && seam < 0.2 && rng() < 0.05) {
      A.copy(P).applyMatrix4(f.m);
      B.copy(randomUnit(rng, D)).multiplyScalar(0.5).add(N).normalize().multiplyScalar(0.012 + 0.016 * rng()).add(P).applyMatrix4(f.m);
      hairs.add(A, B, POPPY_GREEN.pale, 0.8, POPPY_GREEN.hair, 0.2, delay + 0.3 + rng() * 0.2);
    }
  }
}

/* ---------------------------------------------------------------- seed pod */

/** A ripe pod along local +Z: urn-shaped body, flat ribbed crown. */
export function addSeedPod(cloud, matrix, rng, quality, delay = 0) {
  const f = frame(matrix);
  const h = 0.16;
  const rMax = 0.06;
  const count = Math.round(6000 * quality);
  for (let k = 0; k < count; k++) {
    const t = rng();
    const th = rng() * Math.PI * 2;
    const r = rMax * Math.pow(Math.sin(Math.PI * (0.12 + 0.8 * t)), 0.7) * (0.7 + 0.3 * t);
    P.set(Math.cos(th) * r, Math.sin(th) * r, t * h);
    N.set(Math.cos(th), Math.sin(th), 0.1).normalize();
    C0.copy(POPPY.pod).lerp(POPPY.podLight, smooth(0.3, 1, Math.cos(th - 2.2)) * 0.5).multiplyScalar(0.7 + 0.4 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * (0.8 + 0.4 * rng()), 0, delay + t * 0.2 + rng() * 0.2);
  }
  const top = rMax * 0.95;
  for (let k = 0; k < 2200 * quality; k++) {
    const th = rng() * Math.PI * 2;
    const r = top * Math.sqrt(rng());
    P.set(Math.cos(th) * r, Math.sin(th) * r, h + 0.004);
    N.set(0, 0, 1);
    const ray = smooth(0.8, 0.95, Math.abs(((th / (Math.PI * 2)) * 10) % 1 - 0.5) * 2);
    C0.copy(POPPY.crown).lerp(POPPY.pollen, ray * 0.6).multiplyScalar(0.8 + 0.35 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * (0.8 + 0.4 * rng()), 0, delay + 0.3 + rng() * 0.2);
  }
}

/* -------------------------------------------------------------- lobed leaf */

/** Pinnate, deeply lobed leaf: a petal surface with the gaps between lobes left empty. */
export function addLobedLeaf(cloud, matrix, rng, quality, length, delay = 0) {
  const f = frame(matrix);
  const params = {
    ...PETAL_DEFAULTS,
    length,
    width: 0.16,
    widthPeak: 0.42,
    baseWidth: 0.1,
    tipPower: 0.9,
    baseAngle: 0.05,
    tipAngle: 0.35 + rng() * 0.25,
    bendPower: 1.6,
    sweep: (rng() - 0.5) * 0.3,
    twist: (rng() - 0.5) * 0.4,
    cupBase: 0.1,
    reflex: 0.05,
    channel: 0.006,
    channelWidth: 0.012,
    ruffle: 0.004,
    ruffleFreq: 9,
    edgeNoise: 0.02,
    baseOffset: 0,
    seed: Math.floor(rng() * 1000),
  };
  const geo = createPetalGeometry(110, 36);
  updatePetalGeometry(geo, params);
  const lobes = 6;
  const phL = rng() * 0.2;
  const phR = 0.5 + rng() * 0.2;
  sampleGrid(geo, 60000 * quality, rng, (p, n, u, v) => {
    const z = (u * lobes + (v > 0 ? phL : phR)) % 1;
    const reach = 0.24 + 0.76 * Math.pow(z, 1.6);
    if (Math.abs(v) > reach) return;
    leafColor(C0, u, v, params.seed, rng);
    emitPoint(cloud, f, p, n, C0, DOT * (0.75 + 0.5 * rng()), u, delay + u * 0.25 + rng() * 0.2);
  });
  geo.dispose();
}

/* -------------------------------------------------------------- stem, tie */

/** Thin wiry stem covered in short pale hairs. */
export function addHairyStem(cloud, hairs, curve, rng, quality, radius = 0.008, delay = 0) {
  const f = frame(new THREE.Matrix4());
  sampleCurveTube(curve, () => radius, 0.0042 / Math.sqrt(quality), rng, (p, n, t) => {
    C0.copy(POPPY_GREEN.mid).lerp(POPPY_GREEN.deep, rng() * 0.5).multiplyScalar(0.8 + 0.4 * rng());
    emitPoint(cloud, f, p, n, C0, DOT * (0.8 + 0.4 * rng()), 0, delay + (1 - t) * 0.3);
  });
  const len = curve.getLength();
  const count = Math.round(len * 120 * quality);
  const T = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const t = 0.04 + 0.92 * rng();
    curve.getPointAt(t, P);
    curve.getTangentAt(t, T);
    randomUnit(rng, N);
    N.addScaledVector(T, -N.dot(T)).normalize();
    A.copy(P).addScaledVector(N, radius);
    B.copy(A).addScaledVector(N, 0.012 + 0.02 * rng()).addScaledVector(T, 0.008);
    hairs.add(A, B, POPPY_GREEN.pale, 0.75, POPPY_GREEN.hair, 0.15, delay + 0.3 + (1 - t) * 0.3);
  }
}

export function addRaffia(cloud, center, rng, quality, delay = 0) {
  const f = frame(new THREE.Matrix4());
  for (let k = 0; k < 900 * quality; k++) {
    const a = rng() * Math.PI * 2;
    const y = (rng() - 0.5) * 0.035;
    N.set(Math.cos(a), 0, Math.sin(a));
    P.set(center.x + N.x * 0.035, center.y + y, center.z + N.z * 0.035);
    C0.copy(RAFFIA).multiplyScalar(0.75 + 0.4 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * 1.1, 0, delay);
  }
}
