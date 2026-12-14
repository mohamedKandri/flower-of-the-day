import * as THREE from 'three';
import { PETAL_DEFAULTS } from '../lily/petalGeometry.js';
import { sampleCurveTube } from '../lily/cloud.js';
import { addPetal, emitPoint, frame, DOT } from '../lily/parts.js';
import { TULIP, TULIP_GREEN, BAND } from './palette.js';

/**
 * Tulip parts, drawn as stippled point clouds with the same petal generator
 * as every other flower. Local frame of a head: +Z is the flower axis (the
 * cup opens towards +Z), so the tepals start almost upright and curve in.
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

/* ----------------------------------------------------------------- colours */

function tepalColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(TULIP.deep).lerp(TULIP.aubergine, smooth(0.0, 0.25, u));
  out.lerp(TULIP.purple, smooth(0.2, 0.65, u));
  out.lerp(TULIP.violet, smooth(0.6, 1, u) * 0.6);
  // satin sheen: a soft lighter band beside the midrib
  const band = 1 - smooth(0.0, 0.22, Math.abs(v - 0.22));
  out.lerp(TULIP.light, band * smooth(0.15, 0.4, u) * (1 - smooth(0.85, 1, u)) * 0.35);
  // the dark star at the base, seen when the bloom opens
  out.lerp(TULIP.star, (1 - smooth(0.12, 0.2, u + av * 0.06)) * 0.9);
  out.lerp(TULIP.rim, smooth(0.9, 1, av + (rng() - 0.5) * 0.08) * 0.2);
  return out.multiplyScalar(0.72 + 0.4 * rng());
}

function budColor(out, u, v, seed, rng) {
  out.copy(TULIP_GREEN.mid).lerp(TULIP.aubergine, smooth(0.15, 0.55, u));
  out.lerp(TULIP.purple, smooth(0.55, 1, u) * 0.8);
  out.lerp(TULIP.rim, smooth(0.9, 1, Math.abs(v)) * 0.15);
  return out.multiplyScalar(0.72 + 0.4 * rng());
}

function leafColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(TULIP_GREEN.deep).lerp(TULIP_GREEN.mid, smooth(0, 0.3, u) * 0.8 + 0.2);
  out.lerp(TULIP_GREEN.light, smooth(0.4, 1, av) * 0.35 + smooth(0.6, 1, u) * 0.15);
  if (av < 0.04) out.lerp(TULIP_GREEN.pale, 0.45);
  return out.multiplyScalar(0.75 + 0.42 * rng());
}

/* ------------------------------------------------------------------- head */

/**
 * Six tepals in two whorls. `open` = 0 is a goblet (tepals curve in at the
 * top), 1 is a bloom blown wide open with its dark star and stamens showing.
 */
export function addTulipHead(cloud, hairs, matrix, rng, quality, delay = 0, open = 0) {
  const turn = (a) => new THREE.Matrix4().multiplyMatrices(matrix, new THREE.Matrix4().makeRotationZ(a));
  const seed = () => Math.floor(rng() * 1000);
  const a0 = rng() * Math.PI * 2;

  for (const [k, outer] of [[1, false], [3, false], [5, false], [0, true], [2, true], [4, true]]) {
    const params = {
      ...PETAL_DEFAULTS,
      length: (outer ? 0.42 : 0.4) * (0.95 + 0.1 * rng()),
      width: outer ? 0.165 : 0.15,
      widthPeak: 0.58,
      baseWidth: 0.45,
      tipPower: 0.95,
      baseAngle: open ? 1.1 + rng() * 0.2 : outer ? 0.62 : 0.52,
      tipAngle: open ? 1.8 + rng() * 0.35 : -0.3 + rng() * 0.1,
      bendPower: open ? 1.3 : 1.15,
      sweep: (rng() - 0.5) * 0.15,
      twist: (rng() - 0.5) * 0.25,
      cupBase: open ? 0.3 : 0.75,
      reflex: open ? -0.1 : -0.45,
      channel: 0.006,
      channelWidth: 0.03,
      ruffle: 0.002,
      ruffleFreq: 6,
      edgeNoise: 0,
      baseOffset: outer ? 0.035 : 0.028,
      zOffset: outer ? 0 : 0.006,
      seed: seed(),
    };
    const a = a0 + (k * Math.PI) / 3 + (rng() - 0.5) * 0.12;
    addPetal(cloud, null, frame(turn(a)), params, tepalColor, rng, { density: 78000 * quality, delay: delay + (outer ? 0.08 : 0) + rng() * 0.06 });
  }

  if (!open) return;
  // pistil and six dark stamens in the middle of an open bloom
  const f = frame(matrix);
  for (let i = 0; i < 900 * quality; i++) {
    const th = rng() * Math.PI * 2;
    const t = rng();
    const r = 0.022 * (1 - 0.3 * t);
    P.set(Math.cos(th) * r, Math.sin(th) * r, 0.01 + t * 0.07);
    N.set(Math.cos(th), Math.sin(th), 0.3).normalize();
    C0.copy(TULIP.pistil).multiplyScalar(0.75 + 0.35 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * (0.9 + 0.3 * rng()), 0.1, delay + 0.3 + rng() * 0.2);
  }
  for (let i = 0; i < 6; i++) {
    const th = (i / 6) * Math.PI * 2 + 0.3;
    for (let s = 0; s < 3; s++) {
      const jt = (rng() - 0.5) * 0.08;
      A.set(Math.cos(th) * 0.03, Math.sin(th) * 0.03, 0.01).applyMatrix4(f.m);
      B.set(Math.cos(th + jt) * 0.06, Math.sin(th + jt) * 0.06, 0.07 + s * 0.004).applyMatrix4(f.m);
      hairs.add(A, B, TULIP.stamen, 1, TULIP.stamen, 1, delay + 0.4 + rng() * 0.2);
    }
  }
}

/** A tight bud: slim tepals, green at the base, purple coming through above. */
export function addTulipBud(cloud, matrix, rng, quality, delay = 0) {
  const turn = (a) => new THREE.Matrix4().multiplyMatrices(matrix, new THREE.Matrix4().makeRotationZ(a));
  for (let k = 0; k < 6; k++) {
    addPetal(
      cloud,
      null,
      frame(turn((k * Math.PI) / 3 + rng() * 0.1)),
      {
        ...PETAL_DEFAULTS,
        length: 0.27 + 0.02 * rng(),
        width: 0.085,
        widthPeak: 0.5,
        baseWidth: 0.5,
        tipPower: 1.1,
        baseAngle: 0.38,
        tipAngle: -0.18,
        bendPower: 1.2,
        cupBase: 0.8,
        reflex: -0.5,
        channel: 0.004,
        ruffle: 0,
        edgeNoise: 0.01,
        baseOffset: 0.02,
        seed: Math.floor(rng() * 1000),
      },
      budColor,
      rng,
      { density: 70000 * quality, delay: delay + rng() * 0.1 },
    );
  }
}

/* ------------------------------------------------------------------ leaves */

/** Broad strap leaf, folded along the midrib. */
export function addStrapLeaf(cloud, matrix, rng, quality, length, delay = 0) {
  addPetal(
    cloud,
    null,
    frame(matrix),
    {
      ...PETAL_DEFAULTS,
      length,
      width: 0.11,
      widthPeak: 0.32,
      baseWidth: 0.6,
      tipPower: 1.3,
      baseAngle: 0.04,
      tipAngle: 0.55 + rng() * 0.4,
      bendPower: 1.8,
      sweep: (rng() - 0.5) * 0.3,
      twist: (rng() - 0.5) * 0.6,
      cupBase: 0.45,
      reflex: 0.05,
      channel: 0.012,
      channelWidth: 0.02,
      ruffle: 0.008,
      ruffleFreq: 7,
      edgeNoise: 0.01,
      baseOffset: 0,
      seed: Math.floor(rng() * 1000),
    },
    leafColor,
    rng,
    { density: 55000 * quality, delay },
  );
}

/* -------------------------------------------------------------- stem, band */

export function addTulipStem(cloud, curve, rng, quality, radius = 0.011, delay = 0) {
  const f = frame(new THREE.Matrix4());
  sampleCurveTube(curve, (t) => radius * (0.9 + 0.2 * t), 0.0042 / Math.sqrt(quality), rng, (p, n, t) => {
    C0.copy(TULIP_GREEN.stem).lerp(TULIP_GREEN.deep, rng() * 0.45).lerp(TULIP_GREEN.pale, smooth(0.2, 1, n.x * -0.45 + n.y * 0.6 + n.z * 0.75) * 0.25);
    C0.multiplyScalar(0.8 + 0.4 * rng());
    emitPoint(cloud, f, p, n, C0, DOT * (0.8 + 0.4 * rng()), 0, delay + (1 - t) * 0.3);
  });
}

export function addBand(cloud, center, rng, quality, delay = 0) {
  const f = frame(new THREE.Matrix4());
  for (let k = 0; k < 900 * quality; k++) {
    const a = rng() * Math.PI * 2;
    const y = (rng() - 0.5) * 0.035;
    N.set(Math.cos(a), 0, Math.sin(a));
    P.set(center.x + N.x * 0.04, center.y + y, center.z + N.z * 0.04);
    C0.copy(BAND).multiplyScalar(0.7 + 0.4 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * 1.1, 0, delay);
  }
}
