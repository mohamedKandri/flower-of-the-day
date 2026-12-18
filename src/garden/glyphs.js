import * as THREE from 'three';

/**
 * Field flowers: small, light versions of each day's flower, a few hundred dots
 * each, so a whole patch of them costs less than one petal of the real bouquet.
 * Every builder plants one plant at `base` (on the ground, y = 0) into a PointBuilder.
 *
 * To add tomorrow's flower to the garden, add a builder here under its id.
 * Flowers without one get a simple daisy in their accent colour.
 */

const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _c = new THREE.Color();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _s = new THREE.Vector3();
const _n = new THREE.Vector3();

export const GLYPH_DOT = 0.026; // world size of one field dot

const C = (hex) => new THREE.Color(hex);
const GREEN = C('#3E6B35');
const GREEN_LIGHT = C('#5E8E45');
const GREEN_DARK = C('#24421F');

/** Shared drawing context for one patch. */
export class Pen {
  constructor(cloud, rng, { quality = 1, glow = 1, delay = [0, 1] } = {}) {
    this.cloud = cloud;
    this.rng = rng;
    this.q = quality;
    this.glow = glow;
    this.delay = delay;
  }

  n(count) {
    return Math.max(2, Math.round(count * this.q));
  }

  dot(p, color, size = 1, normal = UP, u = 0) {
    const r = this.rng;
    const k = (0.86 + 0.22 * r()) * this.glow;
    _c.setRGB(color.r * k, color.g * k, color.b * k);
    const [d0, d1] = this.delay;
    // fewer dots in the field: make each a bit larger to keep shapes closed
    this.cloud.add(p, normal, _c, GLYPH_DOT * size / Math.sqrt(this.q), u, d0 + (d1 - d0) * r());
  }

  /** Dots along a curve (stems, branches). */
  line(curve, color, { spacing = 0.02, size = 0.9, width = 0 } = {}) {
    const len = curve.getLength();
    const count = this.n(len / spacing);
    for (let i = 0; i < count; i++) {
      curve.getPointAt(this.rng(), _p);
      if (width) _p.x += (this.rng() - 0.5) * width, _p.z += (this.rng() - 0.5) * width;
      this.dot(_p, color, size);
    }
  }

  /**
   * One petal (or leaf): a pointed oval from `origin` along `dir`, `width` across,
   * curled `cup` towards `normal` near the tip. Colour goes from `c0` (base) to `c1` (tip).
   */
  petal(origin, dir, normal, len, width, c0, c1, { count = 26, cup = 0, bulge = 0, size = 1 } = {}) {
    const r = this.rng;
    _s.crossVectors(dir, normal).normalize();
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const u = Math.sqrt(r());
      const w = width * Math.sin(Math.PI * Math.pow(u, 0.75)) * 0.5;
      const v = (r() * 2 - 1) * w;
      _p.copy(origin)
        .addScaledVector(dir, u * len)
        .addScaledVector(_s, v)
        .addScaledVector(normal, cup * u * u * len - bulge * Math.sin(Math.PI * u) * len);
      _c.copy(c0).lerp(c1, u);
      this.dot(_p, _c, size, normal, u);
    }
  }

  /** A filled disc of dots (flower centres). */
  disc(center, normal, radius, c0, c1, count = 20, size = 1, dome = 0) {
    const r = this.rng;
    perpendicular(normal, _a, _b);
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const rr = Math.sqrt(r());
      const th = r() * Math.PI * 2;
      _p.copy(center)
        .addScaledVector(_a, Math.cos(th) * rr * radius)
        .addScaledVector(_b, Math.sin(th) * rr * radius)
        .addScaledVector(normal, dome * (1 - rr * rr) * radius);
      _c.copy(c1).lerp(c0, rr);
      this.dot(_p, _c, size, normal);
    }
  }

  /** A loose ball of dots (cherry blossom clusters, buds). */
  ball(center, radius, colors, count, size = 1) {
    const r = this.rng;
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      randomUnit(r, _n);
      _p.copy(center).addScaledVector(_n, radius * Math.cbrt(r()));
      this.dot(_p, colors[Math.floor(r() * colors.length)], size, _n);
    }
  }
}

function randomUnit(rng, out) {
  const th = rng() * Math.PI * 2;
  const z = rng() * 2 - 1;
  const s = Math.sqrt(1 - z * z);
  return out.set(Math.cos(th) * s, Math.sin(th) * s, z);
}

/** Two unit vectors perpendicular to n and to each other. */
function perpendicular(n, a, b) {
  a.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize();
  b.crossVectors(n, a).normalize();
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** A stem from the ground to `top`, slightly bowed. */
function stem(pen, base, top, color = GREEN, bow = 0.04, size = 0.85) {
  const mid = base.clone().lerp(top, 0.5).add(V(pen.rng.signed(bow), 0, pen.rng.signed(bow)));
  pen.line(new THREE.QuadraticBezierCurve3(base.clone(), mid, top.clone()), color, { size });
}

/** Petals arranged around an axis: `tilt` is the angle from the axis (0 = closed up, PI/2 = flat). */
function ring(pen, center, axis, count, tilt, len, width, c0, c1, opts = {}, turn = 0) {
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  perpendicular(axis, a, b);
  for (let i = 0; i < count; i++) {
    const phi = turn + (i / count) * Math.PI * 2 + pen.rng.signed(0.12);
    const radial = a.clone().multiplyScalar(Math.cos(phi)).addScaledVector(b, Math.sin(phi));
    const t = tilt + pen.rng.signed(0.08);
    const dir = axis.clone().multiplyScalar(Math.cos(t)).addScaledVector(radial, Math.sin(t)).normalize();
    // the petal's inner face points back towards the axis
    const normal = axis.clone().multiplyScalar(Math.sin(t)).addScaledVector(radial, -Math.cos(t)).normalize();
    pen.petal(center, dir, normal, len * (0.9 + 0.2 * pen.rng()), width, c0, c1, opts);
  }
}

function leaf(pen, base, dir, len, width, opts = {}) {
  const d = dir.clone().normalize();
  const side = new THREE.Vector3().crossVectors(d, UP);
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  const normal = new THREE.Vector3().crossVectors(side.normalize(), d).normalize();
  pen.petal(base, d, normal, len, width, GREEN_DARK, GREEN_LIGHT, { count: 22, cup: -0.25, ...opts });
}

/** The way a head looks: mostly up, a bit towards the viewer. */
function headAxis(pen, face, up = 0.7, out = 0.6) {
  return V(face.x * out + pen.rng.signed(0.25), up, face.z * out + pen.rng.signed(0.25)).normalize();
}

// ---------------------------------------------------------------------------

const LILY = { base: C('#C2185B'), mid: C('#F49AC1'), tip: C('#FFE1EE'), stamen: C('#8A2A10') };
const IRIS = { std: C('#7F8CFF'), stdTip: C('#B8C0FF'), fall: C('#3440C4'), fallTip: C('#5E6AF0'), beard: C('#F6D36B') };
const POPPY = { base: C('#1A0806'), petal: C('#E8261C'), tip: C('#FF5A3A'), centre: C('#2A1810'), crown: C('#3D2A4A') };
const SUN = { ray: C('#FFB300'), rayTip: C('#FFD54A'), disc: C('#3B1E08'), discRim: C('#7A4210') };
const TULIP = { base: C('#3A1060'), mid: C('#6A2A9C'), tip: C('#B07AE0') };
const ORCHID = { petal: C('#F4E8F0'), tip: C('#FFFFFF'), lip: C('#C2186B'), gold: C('#F6D36B') };
const CHERRY = { bark: C('#3A2420'), barkLight: C('#6A4A40'), petals: [C('#FBE3EC'), C('#F4B6CC'), C('#FFFFFF'), C('#F4B6CC'), C('#D9487A')] };

export const GLYPHS = {
  lily(pen, base, face) {
    const r = pen.rng;
    const h = r.range(0.55, 0.85);
    const top = base.clone().add(V(r.signed(0.08), h, r.signed(0.08)));
    stem(pen, base, top);
    leaf(pen, base.clone().add(V(0, h * 0.35, 0)), V(r.signed(1), 0.9, r.signed(1)), 0.2, 0.05);
    const axis = headAxis(pen, face);
    ring(pen, top, axis, 6, 1.0, 0.17, 0.07, LILY.base, LILY.tip, { count: 26, cup: -0.35 }, r() * 6);
    pen.ball(top.clone().addScaledVector(axis, 0.06), 0.03, [LILY.stamen], 6, 0.8);
  },

  iris(pen, base, face) {
    const r = pen.rng;
    const h = r.range(0.6, 0.85);
    const top = base.clone().add(V(r.signed(0.05), h, r.signed(0.05)));
    stem(pen, base, top, GREEN, 0.02);
    for (let i = 0; i < 2; i++) leaf(pen, base, V(r.signed(0.3), 1, r.signed(0.3)), h * r.range(0.6, 0.9), 0.045, { cup: 0.05 });
    const axis = headAxis(pen, face, 1, 0.25);
    const turn = r() * 6;
    ring(pen, top, axis, 3, 0.35, 0.15, 0.08, IRIS.std, IRIS.stdTip, { count: 26, cup: 0.35 }, turn);
    ring(pen, top, axis, 3, 1.9, 0.16, 0.09, IRIS.fall, IRIS.fallTip, { count: 28, cup: -0.3 }, turn + Math.PI / 3);
    pen.ball(top, 0.025, [IRIS.beard], 5, 0.8);
  },

  poppy(pen, base, face) {
    const r = pen.rng;
    const h = r.range(0.4, 0.72);
    const top = base.clone().add(V(r.signed(0.12), h, r.signed(0.12)));
    stem(pen, base, top, GREEN_LIGHT, 0.09, 0.75);
    const axis = headAxis(pen, face, 0.8, 0.5);
    ring(pen, top, axis, 4, 1.05, 0.13, 0.15, POPPY.base, POPPY.tip, { count: 34, cup: 0.45 }, r() * 6);
    pen.disc(top.clone().addScaledVector(axis, 0.03), axis, 0.035, POPPY.centre, POPPY.crown, 10, 0.9, 0.5);
    if (r() < 0.35) {
      // a nodding bud beside it
      const bud = base.clone().add(V(r.signed(0.15), h * 0.75, r.signed(0.15)));
      stem(pen, base, bud, GREEN_LIGHT, 0.06, 0.7);
      pen.ball(bud.clone().add(V(0.03, -0.04, 0)), 0.035, [GREEN, GREEN_LIGHT], 10, 0.9);
    }
  },

  sunflower(pen, base, face) {
    const r = pen.rng;
    const h = r.range(0.95, 1.4);
    const top = base.clone().add(V(r.signed(0.06), h, r.signed(0.06)));
    stem(pen, base, top, GREEN, 0.03, 1.1);
    for (let i = 0; i < 3; i++) {
      const at = base.clone().lerp(top, 0.3 + 0.2 * i);
      leaf(pen, at, V(r.signed(1), 0.25, r.signed(1)), 0.17, 0.13, { cup: -0.3 });
    }
    const axis = headAxis(pen, face, 0.35, 1);
    pen.disc(top, axis, 0.085, SUN.disc, SUN.discRim, 46, 0.95, 0.15);
    ring(pen, top.clone().addScaledVector(axis, -0.005), axis, 20, 1.45, 0.12, 0.035, SUN.ray, SUN.rayTip, { count: 9, cup: -0.1 }, r() * 6);
  },

  tulip(pen, base, face) {
    const r = pen.rng;
    const h = r.range(0.38, 0.62);
    const top = base.clone().add(V(r.signed(0.04), h, r.signed(0.04)));
    stem(pen, base, top, GREEN_LIGHT, 0.03);
    for (let i = 0; i < 2; i++) leaf(pen, base, V(r.signed(0.6), 1, r.signed(0.6)), h * 0.7, 0.08, { cup: -0.2 });
    const axis = headAxis(pen, face, 1, 0.12);
    ring(pen, top.clone().addScaledVector(axis, -0.03), axis, 6, 0.22, 0.15, 0.09, TULIP.base, TULIP.tip, { count: 28, cup: 0.15, bulge: 0.22 }, r() * 6);
  },

  orchid(pen, base, face) {
    const r = pen.rng;
    const lean = V(face.x + r.signed(0.5), 0, face.z + r.signed(0.5)).normalize();
    const h = r.range(0.5, 0.75);
    const curve = new THREE.CubicBezierCurve3(
      base.clone(),
      base.clone().add(V(0, h * 0.7, 0)),
      base.clone().add(V(0, h, 0)).addScaledVector(lean, 0.15),
      base.clone().add(V(0, h * 0.85, 0)).addScaledVector(lean, 0.38),
    );
    pen.line(curve, C('#4A5A30'), { size: 0.7 });
    for (let i = 0; i < 3; i++) {
      const d = V(Math.cos(i * 2.1 + r()), 0.1, Math.sin(i * 2.1 + r()));
      pen.petal(base.clone().add(V(0, 0.02, 0)), d.normalize(), UP, 0.2, 0.09, GREEN_DARK, GREEN, { count: 22, cup: -0.15 });
    }
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const at = curve.getPointAt(0.45 + (0.55 * i) / n);
      const f = V(face.x, 0.15, face.z).normalize();
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      perpendicular(f, a, b);
      const s = 0.8 + 0.25 * (1 - i / n);
      const petal = (ang, len, width, c0, c1) => {
        const d = a.clone().multiplyScalar(Math.cos(ang)).addScaledVector(b, Math.sin(ang)).normalize();
        pen.petal(at, d, f, len * s, width * s, c0, c1, { count: 14, cup: 0.05 });
      };
      // b points roughly up: dorsal sepal, two lower sepals, two wide petals, a small magenta lip
      petal(Math.PI / 2, 0.07, 0.035, ORCHID.petal, ORCHID.tip);
      petal(Math.PI * 1.2, 0.065, 0.03, ORCHID.petal, ORCHID.tip);
      petal(Math.PI * 1.8, 0.065, 0.03, ORCHID.petal, ORCHID.tip);
      petal(0.15, 0.06, 0.055, ORCHID.petal, ORCHID.tip);
      petal(Math.PI - 0.15, 0.06, 0.055, ORCHID.petal, ORCHID.tip);
      pen.ball(at.clone().addScaledVector(b, -0.018).addScaledVector(f, 0.01), 0.016, [ORCHID.lip, ORCHID.lip, ORCHID.gold], 6, 0.8);
    }
  },

  cherry(pen, base, face, { tree = true } = {}) {
    const r = pen.rng;
    if (!tree) {
      // a fallen petal on the ground
      pen.dot(base.clone().add(V(0, 0.01, 0)), CHERRY.petals[Math.floor(r() * 3)], 0.8);
      return;
    }
    const h = r.range(1.1, 1.5);
    const fork = base.clone().add(V(r.signed(0.1), h * 0.55, r.signed(0.1)));
    pen.line(new THREE.QuadraticBezierCurve3(base.clone(), base.clone().add(V(r.signed(0.08), h * 0.3, r.signed(0.08))), fork), CHERRY.bark, { size: 1.2, width: 0.03, spacing: 0.008 });
    const branches = 4 + Math.floor(r() * 3);
    for (let i = 0; i < branches; i++) {
      const th = (i / branches) * Math.PI * 2 + r.signed(0.4);
      const len = r.range(0.4, 0.7);
      const tip = fork.clone().add(V(Math.cos(th) * len * 0.8, len * r.range(0.45, 0.9), Math.sin(th) * len * 0.8));
      const mid = fork.clone().lerp(tip, 0.5).add(V(0, r.signed(0.08), 0));
      const curve = new THREE.QuadraticBezierCurve3(fork.clone(), mid, tip);
      pen.line(curve, CHERRY.barkLight, { size: 0.8, spacing: 0.012 });
      // clusters of blossom along the outer half
      const clusters = 4;
      for (let k = 0; k < clusters; k++) {
        const at = curve.getPointAt(0.4 + (0.6 * k) / (clusters - 1)).add(V(r.signed(0.06), r.signed(0.05), r.signed(0.06)));
        pen.ball(at, r.range(0.08, 0.13), CHERRY.petals, 30, 0.95);
      }
    }
  },
};

/** For flowers that have no field version yet: a simple daisy in their colour. */
export function genericGlyph(accent) {
  const petal = C(accent);
  const tip = petal.clone().lerp(new THREE.Color('#ffffff'), 0.4);
  return (pen, base, face) => {
    const r = pen.rng;
    const h = r.range(0.45, 0.75);
    const top = base.clone().add(V(r.signed(0.06), h, r.signed(0.06)));
    stem(pen, base, top);
    const axis = headAxis(pen, face);
    ring(pen, top, axis, 7, 1.25, 0.11, 0.05, petal, tip, { count: 16, cup: -0.1 }, r() * 6);
    pen.disc(top, axis, 0.03, C('#F6D36B'), C('#C08A20'), 10);
  };
}

/** How each flower fills its patch: plants per patch and their spacing. */
export const PLANTING = {
  lily: { count: 16 },
  iris: { count: 18 },
  poppy: { count: 26 },
  sunflower: { count: 13 },
  tulip: { count: 30 },
  orchid: { count: 11 },
  cherry: { count: 3, scatter: 70 },
};

/** The colour the patch glows in (today's halo, labels). */
export const ACCENT = {
  lily: '#F49AC1',
  iris: '#8C9BFF',
  poppy: '#FF5A3A',
  sunflower: '#FFC82E',
  tulip: '#B07AE0',
  orchid: '#F2C9DE',
  cherry: '#F4B6CC',
};
