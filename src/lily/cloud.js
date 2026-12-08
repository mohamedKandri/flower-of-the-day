import * as THREE from 'three';

/**
 * Point-cloud building blocks. Every visible part of the bouquet is a cloud
 * of tiny dots (stippling) plus thin line "hairs" — no meshes.
 */

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();

export const LIGHT_DIR = new THREE.Vector3(-0.45, 0.6, 0.75).normalize();

/** Bakes soft lighting into a colour (petals are thin: back faces glow through). */
export function shade(out, color, normal, ambient = 0.34, strength = 0.95) {
  const d = normal.dot(LIGHT_DIR);
  const lam = d > 0 ? d : -d * 0.5;
  const k = ambient + strength * lam;
  return out.setRGB(color.r * k, color.g * k, color.b * k);
}

export class PointBuilder {
  constructor(rng) {
    this.rng = rng;
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.rnd = [];
    this.size = [];
    this.u = [];
  }

  /** delay in [0,1]: when this dot arrives during the reveal */
  add(p, n, c, size, u = 0, delay = this.rng()) {
    const r = this.rng;
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.col.push(c.r, c.g, c.b);
    // random scatter direction (reveal + shimmer)
    const th = r() * Math.PI * 2;
    const z = r() * 2 - 1;
    const s = Math.sqrt(1 - z * z);
    const m = 0.6 + 0.4 * r();
    this.rnd.push(Math.cos(th) * s * m, Math.sin(th) * s * m, z * m, delay);
    this.size.push(size);
    this.u.push(u);
  }

  get count() {
    return this.size.length;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aRand', new THREE.Float32BufferAttribute(this.rnd, 4));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(this.size, 1));
    g.setAttribute('aU', new THREE.Float32BufferAttribute(this.u, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

export class LineBuilder {
  constructor(rng) {
    this.rng = rng;
    this.pos = [];
    this.col = [];
    this.rnd = [];
    this.tip = [];
  }

  /** a segment from a (tip 0) to b (tip 1), colours with alpha */
  add(a, b, c0, a0, c1, a1, delay = this.rng()) {
    const ph = this.rng();
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    this.col.push(c0.r, c0.g, c0.b, a0, c1.r, c1.g, c1.b, a1);
    this.rnd.push(ph, delay, 0, 0, ph, delay, 0, 0);
    this.tip.push(0, 1);
  }

  get count() {
    return this.tip.length / 2;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(this.col, 4));
    g.setAttribute('aRand', new THREE.Float32BufferAttribute(this.rnd, 4));
    g.setAttribute('aTip', new THREE.Float32BufferAttribute(this.tip, 1));
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * Area-weighted random samples on a parametric grid surface (see
 * petalGeometry.js). Calls emit(position, normal, u, v) in the grid's frame.
 * Returns the surface area.
 */
export function sampleGrid(geometry, density, rng, emit, maxCount = Infinity) {
  const { segU, segV } = geometry.userData;
  const P = geometry.attributes.position.array;
  const N = geometry.attributes.normal.array;
  const cols = segV + 1;
  const cells = segU * segV;
  const cdf = new Float32Array(cells);
  let acc = 0;
  const ax = (k) => k * 3;
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = ax(i * cols + j);
      const b = ax((i + 1) * cols + j);
      const d = ax(i * cols + j + 1);
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      acc += Math.sqrt(cx * cx + cy * cy + cz * cz);
      cdf[i * segV + j] = acc;
    }
  }
  const count = Math.min(maxCount, Math.round(acc * density));
  for (let n = 0; n < count; n++) {
    const r = rng() * acc;
    let lo = 0;
    let hi = cells - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.floor(lo / segV);
    const j = lo % segV;
    const s = rng();
    const t = rng();
    const ka = ax(i * cols + j), kb = ax((i + 1) * cols + j), kc = ax((i + 1) * cols + j + 1), kd = ax(i * cols + j + 1);
    const wa = (1 - s) * (1 - t), wb = s * (1 - t), wc = s * t, wd = (1 - s) * t;
    _v.set(
      P[ka] * wa + P[kb] * wb + P[kc] * wc + P[kd] * wd,
      P[ka + 1] * wa + P[kb + 1] * wb + P[kc + 1] * wc + P[kd + 1] * wd,
      P[ka + 2] * wa + P[kb + 2] * wb + P[kc + 2] * wc + P[kd + 2] * wd,
    );
    _n.set(
      N[ka] * wa + N[kb] * wb + N[kc] * wc + N[kd] * wd,
      N[ka + 1] * wa + N[kb + 1] * wb + N[kc + 1] * wc + N[kd + 1] * wd,
      N[ka + 2] * wa + N[kb + 2] * wb + N[kc + 2] * wc + N[kd + 2] * wd,
    ).normalize();
    emit(_v, _n, (i + s) / segU, -1 + (2 * (j + t)) / segV);
  }
  return acc;
}

/** Walks both margins of a grid surface: emit(edgePoint, outwardDir, normal, u). */
export function walkEdges(geometry, step, emit) {
  const { segU, segV } = geometry.userData;
  const P = geometry.attributes.position.array;
  const N = geometry.attributes.normal.array;
  const cols = segV + 1;
  const e = new THREE.Vector3();
  const inner = new THREE.Vector3();
  const out = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  for (let i = 1; i < segU; i += step) {
    for (const [je, ji] of [
      [0, 2],
      [segV, segV - 2],
    ]) {
      const k = (i * cols + je) * 3;
      const ki = (i * cols + ji) * 3;
      e.set(P[k], P[k + 1], P[k + 2]);
      inner.set(P[ki], P[ki + 1], P[ki + 2]);
      out.subVectors(e, inner).normalize();
      nrm.set(N[k], N[k + 1], N[k + 2]).normalize();
      emit(e, out, nrm, i / segU);
    }
  }
}

/** Points scattered through a thin tube around a curve. */
export function sampleCurveTube(curve, radiusAt, spacing, rng, emit) {
  const len = curve.getLength();
  const steps = Math.max(2, Math.round(len / spacing));
  const frames = curve.computeFrenetFrames(steps, false);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPointAt(t, p);
    const r = radiusAt(t);
    const ring = Math.max(3, Math.round((2 * Math.PI * r) / spacing));
    for (let k = 0; k < ring; k++) {
      const a = rng() * Math.PI * 2;
      const N = frames.normals[i];
      const B = frames.binormals[i];
      n.set(
        N.x * Math.cos(a) + B.x * Math.sin(a),
        N.y * Math.cos(a) + B.y * Math.sin(a),
        N.z * Math.cos(a) + B.z * Math.sin(a),
      );
      const rr = r * (0.85 + 0.15 * rng());
      emit(_v.copy(p).addScaledVector(n, rr), n, t);
    }
  }
}
