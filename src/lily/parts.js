import * as THREE from 'three';
import { PETAL_DEFAULTS, createPetalGeometry, updatePetalGeometry } from './petalGeometry.js';
import { sampleGrid, walkEdges, sampleCurveTube, shade } from './cloud.js';
import { LILY, CENTER, WILTED, GREEN, BAND } from './palette.js';

/**
 * Botanical parts drawn as stippled point clouds. Every builder works in a
 * local frame (flower axis = +Z) and writes through `matrix` into the
 * object's frame, so the same code makes every flower of the bouquet.
 */

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (a, b, s) => {
  const x = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453;
  return x - Math.floor(x);
};

// scratch objects
const P = new THREE.Vector3();
const N = new THREE.Vector3();
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const D = new THREE.Vector3();
const C0 = new THREE.Color();
const C1 = new THREE.Color();
const OUT = new THREE.Color();

export const DOT = 0.0076; // world size of one stipple dot

export function frame(matrix) {
  return { m: matrix, n: new THREE.Matrix3().getNormalMatrix(matrix) };
}

export function emitPoint(cloud, f, p, n, color, size, u, delay) {
  P.copy(p).applyMatrix4(f.m);
  N.copy(n).applyMatrix3(f.n).normalize();
  shade(OUT, color, N);
  cloud.add(P, N, OUT, size, u, Math.min(1, Math.max(0, delay)));
}

export function randomUnit(rng, out) {
  const th = rng() * Math.PI * 2;
  const z = rng() * 2 - 1;
  const s = Math.sqrt(1 - z * z);
  return out.set(Math.cos(th) * s, Math.sin(th) * s, z);
}

/* ------------------------------------------------------------------ petal */

/** Colour of a stargazer tepal at (u, v). */
function lilyPetalColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(LILY.crimsonDeep).lerp(LILY.crimson, smooth(0.04, 0.42, u));
  out.lerp(LILY.pink, smooth(0.5, 0.95, av) * 0.5);
  out.lerp(LILY.tip, smooth(0.8, 1, u) * 0.3);

  // yellow-green nectar guide down the middle -> the star in the centre
  const w = 0.1 + 0.2 * (1 - u);
  const star = (1 - smooth(w * 0.5, w, av)) * (1 - smooth(0.3, 0.6, u)) * smooth(0.0, 0.04, u);
  if (star > 0.01) {
    C1.copy(LILY.star).lerp(LILY.starGold, rng() * 0.55);
    out.lerp(C1, star * 0.95);
  }

  // dark raised papillae / speckles, densest near the centre
  const cu = Math.floor(u * 19);
  const cv = Math.floor((v + 1) * 5.5);
  const keep = hash(cu, cv, seed);
  if (keep < 0.92 - 0.78 * u) {
    const fu = u * 19 - cu - (0.3 + 0.4 * hash(cu, cv, seed + 1));
    const fv = (v + 1) * 5.5 - cv - (0.3 + 0.4 * hash(cu, cv, seed + 2));
    const rad = 0.08 + 0.2 * Math.pow(hash(cu, cv, seed + 3), 1.5);
    if (fu * fu * 0.6 + fv * fv < rad * rad) {
      out.lerp(hash(cu, cv, seed + 4) > 0.4 ? LILY.spot : LILY.spotLight, 0.88 - star * 0.4);
    }
  }

  // crease along the midrib
  if (av < 0.035 && u > 0.25 && u < 0.92) out.multiplyScalar(0.62);

  // white-pink rim
  out.lerp(LILY.rim, smooth(0.86, 1.0, av + (rng() - 0.5) * 0.08) * 0.88);
  // stipple grain
  return out.multiplyScalar(0.78 + 0.4 * rng());
}

export function addPetal(cloud, hairs, f, params, colorFn, rng, opts) {
  const geo = createPetalGeometry(110, 36);
  updatePetalGeometry(geo, params);
  const seed = params.seed;

  sampleGrid(geo, opts.density, rng, (p, n, u, v) => {
    colorFn(C0, u, v, seed, rng);
    const rim = Math.abs(v) > 0.9 ? 1.25 : 1;
    emitPoint(cloud, f, p, n, C0, DOT * (0.75 + 0.5 * rng()) * rim, u, opts.delay + u * 0.25 + rng() * 0.2);
  });

  if (hairs && opts.hairColor) {
    walkEdges(geo, 1, (e, out, nrm, u) => {
      if (u < 0.07) return;
      for (let h = 0; h < opts.hairsPerStep; h++) {
        D.copy(out)
          .addScaledVector(nrm, (rng() - 0.5) * 1.3)
          .add(randomUnit(rng, B).multiplyScalar(0.35))
          .normalize();
        const len = (0.01 + 0.042 * Math.pow(rng(), 1.6)) * (0.55 + 0.7 * u) * opts.hairLength;
        A.copy(e).applyMatrix4(f.m);
        B.copy(e).addScaledVector(D, len).applyMatrix4(f.m);
        hairs.add(A, B, opts.hairColor, opts.hairAlpha, LILY.hairTip, 0, opts.delay + 0.3 + u * 0.3 + rng() * 0.2);
      }
    });
  }
  geo.dispose();
}

/* -------------------------------------------------------------- lily head */

export function addLilyHead(cloud, hairs, matrix, rng, quality, delay = 0) {
  const f0 = frame(matrix);
  const roll = rng() * Math.PI * 2;
  for (let i = 0; i < 6; i++) {
    const inner = i % 2 === 0;
    const angle = roll + (i * Math.PI) / 3 + (rng() - 0.5) * 0.18;
    const params = {
      ...PETAL_DEFAULTS,
      length: (inner ? 1.02 : 1.08) * (0.9 + rng() * 0.2),
      width: inner ? 0.27 : 0.22,
      widthPeak: inner ? 0.42 : 0.38,
      baseWidth: 0.25,
      tipPower: 1.25,
      baseAngle: 0.85 + (rng() - 0.5) * 0.2,
      tipAngle: 1.95 + (rng() - 0.5) * 0.5,
      bendPower: 1.35,
      sweep: (rng() - 0.5) * 0.4,
      twist: (rng() - 0.5) * 0.7,
      cupBase: 0.3,
      reflex: 0.55,
      channel: 0.02,
      channelWidth: 0.03,
      ruffle: inner ? 0.07 : 0.05,
      ruffleFreq: 11 + rng() * 6,
      rufflePhase: rng() * 6,
      edgeNoise: 0.05,
      baseOffset: 0.02,
      zOffset: inner ? 0.006 : -0.006,
      seed: Math.floor(rng() * 1000),
    };
    const m = new THREE.Matrix4().multiplyMatrices(matrix, new THREE.Matrix4().makeRotationZ(angle));
    addPetal(cloud, hairs, frame(m), params, lilyPetalColor, rng, {
      density: 70000 * quality,
      delay: delay + rng() * 0.08,
      hairColor: LILY.hair,
      hairAlpha: 0.9,
      hairLength: 1,
      hairsPerStep: quality < 0.7 ? 1 : 2,
    });
  }
  addCenter(cloud, f0, rng, quality, delay + 0.2, 1);
}

/** Stamens with orange anthers, pistil with a three-lobed stigma. */
function addCenter(cloud, f, rng, quality, delay, scale) {
  const spacing = 0.0038 / Math.sqrt(quality);
  for (let i = 0; i < 6; i++) {
    const a = ((i * 60 + 30) * Math.PI) / 180 + (rng() - 0.5) * 0.4;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const reach = (0.36 + rng() * 0.1) * scale;
    const len = (0.4 + rng() * 0.08) * scale;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dx * 0.01, dy * 0.01, 0),
      new THREE.Vector3(dx * reach * 0.25, dy * reach * 0.25, len * 0.45),
      new THREE.Vector3(dx * reach * 0.7, dy * reach * 0.7, len * 0.85),
      new THREE.Vector3(dx * reach, dy * reach, len),
    ]);
    sampleCurveTube(curve, () => 0.0042 * scale, spacing, rng, (p, n, t) => {
      C0.copy(CENTER.filamentPale).lerp(CENTER.filament, t).multiplyScalar(0.8 + 0.35 * rng());
      emitPoint(cloud, f, p, n, C0, DOT * (0.8 + 0.4 * rng()), 0, delay + t * 0.2);
    });

    // versatile anther lying across the filament tip
    const tip = curve.getPoint(1);
    const tan = curve.getTangent(1);
    const across = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 0, 1)).normalize();
    across.applyAxisAngle(tan, (rng() - 0.5) * 0.8);
    const b1 = new THREE.Vector3().crossVectors(across, tan).normalize();
    const count = Math.round(650 * quality * scale);
    for (let k = 0; k < count; k++) {
      randomUnit(rng, D);
      const bump = 1 + 0.15 * rng();
      P.copy(tip)
        .addScaledVector(across, D.x * 0.06 * scale)
        .addScaledVector(b1, D.y * 0.015 * scale * bump)
        .addScaledVector(tan, D.z * 0.012 * scale * bump + 0.008 * scale);
      N.copy(across).multiplyScalar(D.x).addScaledVector(b1, D.y).addScaledVector(tan, D.z).normalize();
      C0.copy(CENTER.anther).lerp(CENTER.antherDark, rng() * 0.6).multiplyScalar(0.8 + 0.4 * rng());
      emitPoint(cloud, f, P, N, C0, DOT * (0.9 + 0.5 * rng()), 0, delay + 0.25 + rng() * 0.1);
    }
  }

  // pistil
  const pc = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.01, 0.01, 0.2 * scale),
    new THREE.Vector3(0.025, 0.05, 0.44 * scale),
  ]);
  sampleCurveTube(pc, (t) => (0.006 + 0.002 * t) * scale, spacing, rng, (p, n) => {
    C0.copy(CENTER.pistil).multiplyScalar(0.8 + 0.35 * rng());
    emitPoint(cloud, f, p, n, C0, DOT, 0, delay + 0.1);
  });
  const st = pc.getPoint(1);
  for (let lobe = 0; lobe < 3; lobe++) {
    const la = (lobe / 3) * Math.PI * 2;
    const cx = st.x + Math.cos(la) * 0.012 * scale;
    const cy = st.y + Math.sin(la) * 0.012 * scale;
    for (let k = 0; k < 140 * quality; k++) {
      randomUnit(rng, D);
      P.set(cx + D.x * 0.014 * scale, cy + D.y * 0.014 * scale, st.z + 0.006 + D.z * 0.012 * scale);
      C0.copy(CENTER.stigma).lerp(CENTER.pistil, rng() * 0.4).multiplyScalar(0.8 + 0.4 * rng());
      emitPoint(cloud, f, P, D, C0, DOT * 1.1, 0, delay + 0.3);
    }
  }
}

/* ------------------------------------------------------------ wilted head */

function wiltedColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(WILTED.base).lerp(WILTED.pale, smooth(0.2, 0.9, av) * 0.6);
  const blush = hash(Math.floor(u * 6), Math.floor((v + 1) * 2.5), seed);
  if (blush > 0.55) out.lerp(WILTED.blush, (blush - 0.55) * 1.6 * smooth(0.2, 0.7, u));
  if (hash(Math.floor(u * 40), Math.floor((v + 1) * 10), seed + 9) > 0.93) out.lerp(WILTED.brown, 0.7);
  out.lerp(WILTED.blush, smooth(0.85, 1, av) * 0.5);
  out.lerp(WILTED.brown, smooth(0.9, 1, u) * 0.35);
  return out.multiplyScalar(0.75 + 0.4 * rng());
}

export function addWiltedHead(cloud, hairs, matrix, rng, quality, delay = 0) {
  const roll = rng() * Math.PI * 2;
  for (let i = 0; i < 6; i++) {
    const params = {
      ...PETAL_DEFAULTS,
      length: 0.74 + rng() * 0.1,
      width: 0.19,
      widthPeak: 0.4,
      baseWidth: 0.35,
      tipPower: 1.1,
      baseAngle: 0.25 + rng() * 0.15,
      tipAngle: 0.75 + rng() * 0.5,
      bendPower: 1.2,
      sweep: (rng() - 0.5) * 0.8,
      twist: (rng() - 0.5) * 0.8,
      cupBase: 0.6,
      reflex: -0.2,
      channel: 0.02,
      ruffle: 0.035,
      ruffleFreq: 14 + rng() * 6,
      rufflePhase: rng() * 6,
      edgeNoise: 0.06,
      baseOffset: 0.02,
      seed: Math.floor(rng() * 1000),
    };
    const m = new THREE.Matrix4().multiplyMatrices(
      matrix,
      new THREE.Matrix4().makeRotationZ(roll + (i * Math.PI) / 3 + (rng() - 0.5) * 0.4),
    );
    addPetal(cloud, hairs, frame(m), params, wiltedColor, rng, {
      density: 60000 * quality,
      delay: delay + rng() * 0.1,
      hairColor: WILTED.hair,
      hairAlpha: 0.55,
      hairLength: 0.7,
      hairsPerStep: 1,
    });
  }
}

/* -------------------------------------------------------------------- bud */

export function addBud(cloud, matrix, rng, quality, delay = 0) {
  const f = frame(matrix);
  const len = 0.5;
  const rMax = 0.075;
  const count = Math.round(9000 * quality);
  for (let k = 0; k < count; k++) {
    const t = rng();
    const th = rng() * Math.PI * 2;
    const lobes = 1 + 0.14 * Math.cos(3 * th);
    const r = rMax * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.75))), 0.85) * lobes;
    if (rng() * rMax * 1.15 > r) continue; // area weighting
    const bend = 0.07 * t * t;
    P.set(Math.cos(th) * r + bend, Math.sin(th) * r, t * len);
    N.set(Math.cos(th), Math.sin(th), -0.3 * Math.cos(Math.PI * t)).normalize();
    C0.copy(GREEN.mid).lerp(GREEN.light, smooth(0.1, 0.6, t)).lerp(GREEN.budTip, smooth(0.6, 1, t) * 0.8);
    if (Math.cos(3 * th) > 0.85) C0.lerp(GREEN.pale, 0.35);
    C0.multiplyScalar(0.75 + 0.45 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * (0.8 + 0.5 * rng()), 0, delay + t * 0.3 + rng() * 0.2);
  }
}

/* ------------------------------------------------------------------ leaf */

function leafColor(out, u, v, seed, rng) {
  const av = Math.abs(v);
  out.copy(GREEN.deep).lerp(GREEN.mid, smooth(0.0, 0.5, u) * 0.8 + 0.2);
  out.lerp(GREEN.light, smooth(0.5, 1, av) * 0.4);
  if (av < 0.06) out.lerp(GREEN.pale, 0.5);
  return out.multiplyScalar(0.75 + 0.45 * rng());
}

export function addLeaf(cloud, matrix, rng, quality, length, delay = 0) {
  addPetal(
    cloud,
    null,
    frame(matrix),
    {
      ...PETAL_DEFAULTS,
      length,
      width: 0.085,
      widthPeak: 0.3,
      baseWidth: 0.5,
      tipPower: 1.3,
      baseAngle: 0.5,
      tipAngle: 1.7 + rng() * 0.3,
      bendPower: 1.8,
      sweep: (rng() - 0.5) * 0.5,
      twist: (rng() - 0.5) * 1.0,
      cupBase: 0.5,
      reflex: -0.2,
      channel: 0.01,
      channelWidth: 0.015,
      ruffle: 0.006,
      ruffleFreq: 9,
      edgeNoise: 0.02,
      baseOffset: 0.0,
      seed: Math.floor(rng() * 1000),
    },
    leafColor,
    rng,
    { density: 55000 * quality, delay },
  );
}

/* ------------------------------------------------------------------ stem */

export function addStem(cloud, curve, rng, quality, radius = 0.011, delay = 0) {
  const f = frame(new THREE.Matrix4());
  sampleCurveTube(curve, (t) => radius * (0.85 + 0.3 * t), 0.0042 / Math.sqrt(quality), rng, (p, n, t) => {
    C0.copy(GREEN.mid).lerp(GREEN.deep, rng() * 0.5).multiplyScalar(0.8 + 0.4 * rng());
    emitPoint(cloud, f, p, n, C0, DOT * (0.8 + 0.4 * rng()), 0, delay + (1 - t) * 0.3);
  });
}

/** Small blue tie where the stems meet. */
export function addBand(cloud, center, rng, quality, delay = 0) {
  const f = frame(new THREE.Matrix4());
  for (let k = 0; k < 700 * quality; k++) {
    const a = rng() * Math.PI * 2;
    const y = (rng() - 0.5) * 0.03;
    N.set(Math.cos(a), 0, Math.sin(a));
    P.set(center.x + N.x * 0.034, center.y + y, center.z + N.z * 0.034);
    C0.copy(BAND).multiplyScalar(0.8 + 0.4 * rng());
    emitPoint(cloud, f, P, N, C0, DOT * 1.1, 0, delay);
  }
}
