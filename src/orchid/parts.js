import * as THREE from 'three';
import { PETAL_DEFAULTS } from '../lily/petalGeometry.js';
import { sampleCurveTube } from '../lily/cloud.js';
import { addPetal, emitPoint, frame, DOT } from '../lily/parts.js';
import { ORCHID, ORCHID_GREEN } from './palette.js';

/**
 * Moth orchid parts as stippled point clouds. Local frame of a flower:
 * +Z faces the viewer, +Y is up, so the flower is almost flat in XY.
 */

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const P = new THREE.Vector3();
const N = new THREE.Vector3();
const C0 = new THREE.Color();

/* ----------------------------------------------------------------- colours */

const tepalColor = (blushReach) => (out, u, v, seed, rng) => {
  out.copy(ORCHID.white).lerp(ORCHID.petal, 0.4 + 0.4 * rng());
  out.lerp(ORCHID.blush, (1 - smooth(0.0, blushReach, u)) * 1.0);
  // fine magenta veins fanning out from the centre
  const vein = Math.pow(Math.abs(Math.cos(v * 9 + seed)), 30);
  out.lerp(ORCHID.vein, vein * (1 - smooth(0.08, blushReach * 0.9, u)) * 0.8);
  out.lerp(ORCHID.shade, smooth(0.85, 1, Math.abs(v)) * 0.35);
  return out.multiplyScalar(0.8 + 0.22 * rng());
};
const petalColor = tepalColor(0.42);
const sepalColor = tepalColor(0.32);

function lipColor(out, u, v, seed, rng) {
  out.copy(ORCHID.lipDeep).lerp(ORCHID.lip, smooth(0.0, 0.5, u) * 0.9);
  out.lerp(ORCHID.lipDeep, smooth(0.8, 1, Math.abs(v)) * 0.5);
  return out.multiplyScalar(0.75 + 0.4 * rng());
}

function lobeColor(out, u, v, seed, rng) {
  out.copy(ORCHID.gold).lerp(ORCHID.lip, smooth(0.75, 1, Math.abs(v)) * 0.8 + (1 - smooth(0, 0.3, u)) * 0.3);
  return out.multiplyScalar(0.7 + 0.35 * rng());
}

function leafColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(ORCHID_GREEN.deep).lerp(ORCHID_GREEN.leaf, smooth(0, 0.25, u) * 0.8 + 0.2);
  // glossy band along one side of the leaf
  out.lerp(ORCHID_GREEN.light, (1 - smooth(0, 0.35, Math.abs(v - 0.35))) * 0.45);
  if (av < 0.035) out.lerp(ORCHID_GREEN.rib, 0.4);
  return out.multiplyScalar(0.72 + 0.4 * rng());
}

/* ----------------------------------------------------------------- flower */

const flat = (o) => ({
  ...PETAL_DEFAULTS,
  widthPeak: 0.5,
  baseWidth: 0.18,
  tipPower: 0.75,
  bendPower: 1.4,
  cupBase: 0.15,
  reflex: 0.05,
  channel: 0.003,
  channelWidth: 0.03,
  ruffle: 0,
  ruffleFreq: 5,
  edgeNoise: 0,
  crinkle: 0.0006,
  baseOffset: 0.008,
  ...o,
});

export function addOrchidFlower(cloud, matrix, rng, quality, delay = 0) {
  const turn = (a) => new THREE.Matrix4().multiplyMatrices(matrix, new THREE.Matrix4().makeRotationZ(a));
  const j = () => (rng() - 0.5) * 0.12;
  const seed = () => Math.floor(rng() * 1000);
  const d = 120000 * quality;
  const UP = Math.PI / 2;

  // sepals: dorsal up, two laterals down and out (behind the petals)
  for (const a of [UP, -UP + 0.62, -UP - 0.62]) {
    addPetal(cloud, null, frame(turn(a + j())), flat({
      length: 0.17 * (0.95 + 0.1 * rng()), width: 0.043, widthPeak: 0.5, tipPower: 0.85,
      baseAngle: 1.38, tipAngle: 1.62 + rng() * 0.12, twist: (rng() - 0.5) * 0.12, zOffset: -0.004, seed: seed(),
    }), sepalColor, rng, { density: d, delay: delay + rng() * 0.08 });
  }
  // petals: broad and round, spread sideways
  for (const a of [0.1, Math.PI - 0.1]) {
    addPetal(cloud, null, frame(turn(a + j())), flat({
      length: 0.18 * (0.95 + 0.1 * rng()), width: 0.085, widthPeak: 0.62, tipPower: 0.5, baseWidth: 0.14,
      baseAngle: 1.32, tipAngle: 1.58 + rng() * 0.12, twist: (rng() - 0.5) * 0.1, cupBase: 0.25, seed: seed(),
    }), petalColor, rng, { density: d, delay: delay + 0.05 + rng() * 0.08 });
  }
  // lip: magenta mid lobe pointing down and forward, two gold side lobes
  addPetal(cloud, null, frame(turn(-UP + j() * 0.5)), flat({
    length: 0.085, width: 0.028, widthPeak: 0.7, tipPower: 0.6, baseWidth: 0.4,
    baseAngle: 0.95, tipAngle: 1.75, cupBase: 0.6, reflex: -0.2, baseOffset: 0.012, zOffset: 0.016, seed: seed(),
  }), lipColor, rng, { density: d * 1.4, delay: delay + 0.2 });
  for (const s of [-1, 1]) {
    addPetal(cloud, null, frame(turn(-UP + s * 0.75)), flat({
      length: 0.055, width: 0.022, widthPeak: 0.55, tipPower: 0.5, baseWidth: 0.4,
      baseAngle: 0.7, tipAngle: 0.5, cupBase: 0.7, baseOffset: 0.01, zOffset: 0.014, seed: seed(),
    }), lobeColor, rng, { density: d * 1.4, delay: delay + 0.22 });
  }
  // column (pale) and gold callus at the centre
  const f = frame(matrix);
  for (let i = 0; i < 700 * quality; i++) {
    const th = rng() * Math.PI * 2, r = Math.sqrt(rng());
    const callus = i % 3 === 0;
    if (callus) P.set(Math.cos(th) * r * 0.012, -0.02 + Math.sin(th) * r * 0.008, 0.03);
    else P.set(Math.cos(th) * r * 0.01, 0.006 + Math.sin(th) * r * 0.022, 0.026 + 0.006 * (1 - r));
    N.set(0, 0, 1);
    C0.copy(callus ? ORCHID.gold : ORCHID.column).multiplyScalar(0.7 + 0.35 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * (0.9 + 0.3 * rng()), 0.1, delay + 0.3 + rng() * 0.2);
  }
}

/** Small round green bud near the spike tips. */
export function addOrchidBud(cloud, center, radius, rng, quality, delay = 0) {
  const f = frame(new THREE.Matrix4());
  const n = Math.round(9000 * quality * (radius / 0.03) ** 2);
  for (let i = 0; i < n; i++) {
    const z = rng() * 2 - 1, th = rng() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    N.set(s * Math.cos(th), z * 0.8, s * Math.sin(th)).normalize();
    P.copy(center).addScaledVector(N, radius);
    C0.copy(ORCHID_GREEN.bud).lerp(ORCHID.blush, smooth(-0.2, 1, N.z) * 0.35).multiplyScalar(0.6 + 0.4 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * (0.8 + 0.3 * rng()), 0, delay);
  }
}

/* ------------------------------------------------------------------ leaves */

/** Broad, thick oval leaf. Local +Z of `matrix` is the leaf direction. */
export function addOvalLeaf(cloud, matrix, rng, quality, length, delay = 0) {
  addPetal(cloud, null, frame(matrix), {
    ...PETAL_DEFAULTS,
    length,
    width: length * 0.3,
    widthPeak: 0.5,
    baseWidth: 0.3,
    tipPower: 0.6,
    baseAngle: 0.05,
    tipAngle: 0.45 + rng() * 0.25,
    bendPower: 1.5,
    sweep: (rng() - 0.5) * 0.2,
    twist: (rng() - 0.5) * 0.5,
    cupBase: 0.35,
    reflex: 0.05,
    channel: 0.014,
    channelWidth: 0.025,
    ruffle: 0,
    ruffleFreq: 4,
    edgeNoise: 0.005,
    crinkle: 0.002,
    baseOffset: 0,
    seed: Math.floor(rng() * 1000),
  }, leafColor, rng, { density: 50000 * quality, delay });
}

/* ------------------------------------------------------------ spike, roots */

export function addTube(cloud, curve, rng, quality, radius, color, delay = 0) {
  const f = frame(new THREE.Matrix4());
  sampleCurveTube(curve, () => radius, 0.0042 / Math.sqrt(quality), rng, (p, n, t) => {
    C0.copy(color).lerp(ORCHID_GREEN.deep, rng() * 0.4).multiplyScalar(0.75 + 0.45 * rng());
    emitPoint(cloud, f, p, n, C0, DOT * (0.8 + 0.4 * rng()), 0, delay + t * 0.4);
  });
}
