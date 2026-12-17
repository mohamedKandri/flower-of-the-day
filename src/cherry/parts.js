import * as THREE from 'three';
import { PETAL_DEFAULTS } from '../lily/petalGeometry.js';
import { sampleCurveTube } from '../lily/cloud.js';
import { addPetal, emitPoint, frame, DOT } from '../lily/parts.js';
import { CHERRY, BARK } from './palette.js';

/**
 * Cherry blossom parts as stippled point clouds. Local frame of a blossom:
 * +Z faces out of the flower, so the five petals spread almost flat in XY.
 */

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const P = new THREE.Vector3();
const N = new THREE.Vector3();
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const C0 = new THREE.Color();

function petalColor(out, u, v, seed, rng) {
  out.copy(CHERRY.pink).lerp(CHERRY.petal, smooth(0.0, 0.55, u));
  out.lerp(CHERRY.white, smooth(0.6, 1, u) * 0.5);
  out.lerp(CHERRY.pink, smooth(0.8, 1, Math.abs(v)) * 0.35);
  return out.multiplyScalar(0.8 + 0.22 * rng());
}

function leafColor(out, u, v, seed, rng) {
  out.copy(BARK.leaf).lerp(BARK.leafLight, smooth(0.3, 1, Math.abs(v)) * 0.4);
  return out.multiplyScalar(0.7 + 0.35 * rng());
}

const flat = (o) => ({
  ...PETAL_DEFAULTS,
  widthPeak: 0.66,
  baseWidth: 0.2,
  tipPower: 0.42,
  baseAngle: 1.2,
  tipAngle: 1.5,
  bendPower: 1.3,
  cupBase: 0.2,
  reflex: 0.0,
  channel: 0.0015,
  channelWidth: 0.02,
  ruffle: 0,
  edgeNoise: 0,
  crinkle: 0.0003,
  baseOffset: 0.003,
  ...o,
});

/** Five rounded petals, a pink heart and a ring of stamens as hair lines. */
export function addBlossom(cloud, hairs, matrix, rng, quality, delay = 0, size = 1) {
  const turn = (a) => new THREE.Matrix4().multiplyMatrices(matrix, new THREE.Matrix4().makeRotationZ(a));
  const a0 = rng() * Math.PI * 2;
  for (let i = 0; i < 5; i++) {
    addPetal(cloud, null, frame(turn(a0 + (i / 5) * Math.PI * 2 + (rng() - 0.5) * 0.15)), flat({
      length: 0.052 * size * (0.92 + 0.16 * rng()), width: 0.026 * size, tipAngle: 1.45 + rng() * 0.2, seed: Math.floor(rng() * 1000),
    }), petalColor, rng, { density: 170000 * quality, delay: delay + rng() * 0.1 });
  }
  const f = frame(matrix);
  for (let i = 0; i < 160 * quality * size; i++) {
    const th = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 0.01 * size;
    P.set(Math.cos(th) * r, Math.sin(th) * r, 0.004);
    N.set(0, 0, 1);
    C0.copy(CHERRY.heart).multiplyScalar(0.7 + 0.35 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * 0.9, 0.1, delay + 0.25);
  }
  const n = Math.round(16 * Math.sqrt(quality));
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2 + rng() * 0.3;
    const l = (0.018 + 0.01 * rng()) * size;
    A.set(Math.cos(th) * 0.004, Math.sin(th) * 0.004, 0.005).applyMatrix4(f.m);
    P.set(Math.cos(th) * l, Math.sin(th) * l, 0.012 + 0.006 * rng());
    B.copy(P).applyMatrix4(f.m);
    hairs.add(A, B, CHERRY.stamen, 0.9, CHERRY.stamen, 0.9, delay + 0.3 + rng() * 0.2);
    for (let k = 0; k < 6; k++) {
      N.set(rng() - 0.5, rng() - 0.5, 1).normalize();
      C0.copy(CHERRY.anther).multiplyScalar(0.8 + 0.3 * rng());
      emitPoint(cloud, f, A.copy(P).addScaledVector(N, 0.0018), N, C0, DOT * 1.05, 0.2, delay + 0.4);
    }
  }
}

export function addCherryBud(cloud, center, radius, rng, quality, delay = 0) {
  const f = frame(new THREE.Matrix4());
  const n = Math.round(2500 * quality * (radius / 0.012) ** 2);
  for (let i = 0; i < n; i++) {
    const z = rng() * 2 - 1, th = rng() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    N.set(s * Math.cos(th), z, s * Math.sin(th));
    P.copy(center).add(A.set(N.x * radius * 0.8, N.y * radius, N.z * radius * 0.8));
    C0.copy(CHERRY.bud).lerp(CHERRY.heart, smooth(0.2, 1, -N.y) * 0.4).multiplyScalar(0.7 + 0.35 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * 0.9, 0, delay);
  }
}

export function addSmallLeaf(cloud, matrix, rng, quality, length, delay = 0) {
  addPetal(cloud, null, frame(matrix), {
    ...PETAL_DEFAULTS,
    length, width: length * 0.28, widthPeak: 0.45, baseWidth: 0.2, tipPower: 1.1,
    baseAngle: 0.1, tipAngle: 0.5, bendPower: 1.4, cupBase: 0.3, reflex: 0, channel: 0.003,
    channelWidth: 0.02, ruffle: 0, edgeNoise: 0.01, crinkle: 0.001, baseOffset: 0, seed: Math.floor(rng() * 1000),
  }, leafColor, rng, { density: 90000 * quality, delay });
}

/** Rough tapered branch: dark bark, stippled, a little lighter on top. */
export function addBranch(cloud, curve, r0, r1, rng, quality, delay = 0) {
  const f = frame(new THREE.Matrix4());
  sampleCurveTube(curve, (t) => r0 + (r1 - r0) * t, 0.004 / Math.sqrt(quality), rng, (p, n, t) => {
    C0.copy(BARK.dark).lerp(BARK.mid, rng() * 0.8).lerp(BARK.light, smooth(0.3, 1, n.y * 0.6 + n.z * 0.5) * 0.45 * rng());
    C0.multiplyScalar(0.75 + 0.45 * rng());
    emitPoint(cloud, f, p, n, C0, DOT * (0.85 + 0.4 * rng()), 0, delay + t * 0.5);
  });
}

export function addRibbon(cloud, center, rng, quality, delay = 0) {
  const f = frame(new THREE.Matrix4());
  for (let k = 0; k < 1100 * quality; k++) {
    const a = rng() * Math.PI * 2;
    N.set(Math.cos(a), 0, Math.sin(a));
    P.set(center.x + N.x * 0.055, center.y + (rng() - 0.5) * 0.04, center.z + N.z * 0.055);
    C0.copy(BARK.ribbon).multiplyScalar(0.7 + 0.4 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * 1.1, 0, delay);
  }
}

/** One loose petal, built around its own origin so it can tumble as it falls. */
export function addLoosePetal(cloud, rng, quality) {
  const m = new THREE.Matrix4().makeRotationX(Math.PI / 2 - 1.2);
  addPetal(cloud, null, frame(m), flat({ length: 0.05, width: 0.026, baseAngle: 1.2, tipAngle: 1.2, baseOffset: -0.025, seed: Math.floor(rng() * 1000) }),
    petalColor, rng, { density: 170000 * quality, delay: 0.6 });
}
