import * as THREE from 'three';

/**
 * Parametric petal / leaf surface.
 *
 * The surface is described in a local frame where
 *   +X = radial direction (away from the flower axis)
 *   +Y = sideways
 *   +Z = flower axis (towards the viewer)
 *
 * A spine curve is integrated from the base: its tangent starts close to the
 * flower axis (baseAngle) and bends outward and backward (tipAngle > PI/2
 * recurves the petal behind the flower, like a real lily tepal).
 * Every cross-section is then offset along the spine's binormal (width) and
 * inner normal (cupping, central furrow, ruffled margins), and twisted.
 *
 *   u in [0,1]  : along the petal, base -> tip
 *   v in [-1,1] : across the petal, margin -> margin
 */
export const PETAL_DEFAULTS = {
  length: 1.5,
  width: 0.3, // half-width at the widest point
  widthPeak: 0.36, // u at which the petal is widest
  baseWidth: 0.22, // relative width of the attachment (claw)
  tipPower: 1.15, // >1 = more acuminate tip
  baseAngle: 0.6, // spine angle from the flower axis at the base (rad)
  tipAngle: 2.1, // spine angle at the tip (rad); > PI/2 curls backwards
  bendPower: 1.6, // how late the recurve happens
  sweep: 0, // sideways sweep of the spine (rad at tip)
  twist: 0, // twist around the spine at the tip (rad)
  cupBase: 0.35, // edges forward near the base (trumpet)
  reflex: 0.4, // edges rolled back towards the tip
  channel: 0.03, // depth of the central nectar furrow
  channelWidth: 0.05,
  ruffle: 0.035, // amplitude of the wavy margin
  ruffleFreq: 17,
  rufflePhase: 0,
  edgeNoise: 0.035, // outline irregularity
  crinkle: 0.006, // fine diagonal crinkle across the surface
  baseOffset: 0.035, // radial distance of the base from the axis
  zOffset: 0,
  seed: 0,
};

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Allocates an indexed grid; positions are filled by updatePetalGeometry. */
export function createPetalGeometry(segU = 120, segV = 44) {
  const cols = segV + 1;
  const count = (segU + 1) * cols;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);

  for (let i = 0; i <= segU; i++) {
    for (let j = 0; j <= segV; j++) {
      const k = i * cols + j;
      uvs[k * 2] = i / segU;
      uvs[k * 2 + 1] = j / segV;
    }
  }

  const indices = [];
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = i * cols + j;
      const b = a + cols;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.userData.segU = segU;
  geometry.userData.segV = segV;
  // scratch buffers for the spine frame
  geometry.userData.spine = new Float32Array((segU + 1) * 12);
  return geometry;
}

/** Writes the surface for parameters `p` into an existing petal geometry. */
export function updatePetalGeometry(geometry, params) {
  const p = params;
  const { segU, segV, spine } = geometry.userData;
  const pos = geometry.attributes.position.array;
  const cols = segV + 1;
  const ds = p.length / segU;
  const peakExp = Math.log(0.5) / Math.log(p.widthPeak);

  // 1. integrate the spine and store its frame (S, T, N, B)
  let sx = p.baseOffset;
  let sy = 0;
  let sz = p.zOffset;
  for (let i = 0; i <= segU; i++) {
    const u = i / segU;
    const th = p.baseAngle + (p.tipAngle - p.baseAngle) * Math.pow(u, p.bendPower);
    const ps = p.sweep * u * u;
    const st = Math.sin(th);
    const ct = Math.cos(th);
    const sp = Math.sin(ps);
    const cp = Math.cos(ps);
    const o = i * 12;
    spine[o] = sx;
    spine[o + 1] = sy;
    spine[o + 2] = sz;
    // tangent
    spine[o + 3] = st * cp;
    spine[o + 4] = st * sp;
    spine[o + 5] = ct;
    // inner normal (faces the flower axis / the viewer)
    spine[o + 6] = -ct * cp;
    spine[o + 7] = -ct * sp;
    spine[o + 8] = st;
    // binormal (sideways)
    spine[o + 9] = -sp;
    spine[o + 10] = cp;
    spine[o + 11] = 0;
    sx += spine[o + 3] * ds;
    sy += spine[o + 4] * ds;
    sz += spine[o + 5] * ds;
  }

  // 2. sweep the cross-sections
  const seed = p.seed;
  for (let i = 0; i <= segU; i++) {
    const u = i / segU;
    const o = i * 12;

    const f = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, peakExp))), p.tipPower);
    let w = p.width * (p.baseWidth * (1 - u) * (1 - u) + (1 - p.baseWidth * (1 - u) * (1 - u)) * f);
    w *= 1 + p.edgeNoise * (0.6 * Math.sin(u * 23.1 + seed * 3.1) + 0.4 * Math.sin(u * 51.7 + seed * 7.3));

    const cup = p.cupBase + (-p.reflex - p.cupBase) * smoothstep(0.06, 0.7, u);
    const tw = p.twist * u * u;
    const ctw = Math.cos(tw);
    const stw = Math.sin(tw);
    const ruffleEnv = smoothstep(0.12, 0.45, u) * (1 - smoothstep(0.9, 1.0, u) * 0.6);
    const chan = p.channel * (1 - 0.85 * u);
    const cw2 = p.channelWidth * p.channelWidth;

    for (let j = 0; j <= segV; j++) {
      const v = -1 + (2 * j) / segV;
      const av = Math.abs(v);
      const x = v * w;
      let h = cup * v * v * w;
      h -= chan * Math.exp(-(x * x) / cw2);
      h +=
        p.ruffle *
        ruffleEnv *
        smoothstep(0.45, 1.0, av) *
        Math.sin(u * p.ruffleFreq + seed * 5.0 + (v > 0 ? 0 : 1.9) + p.rufflePhase) *
        (w / p.width + 0.3);
      // small asymmetric ripple so the two halves never mirror
      h += (p.crinkle ?? 0.006) * Math.sin(u * 31 + v * 4 + seed) * u;

      const xr = x * ctw - h * stw;
      const hr = x * stw + h * ctw;

      const k = (i * cols + j) * 3;
      pos[k] = spine[o] + spine[o + 9] * xr + spine[o + 6] * hr;
      pos[k + 1] = spine[o + 1] + spine[o + 10] * xr + spine[o + 7] * hr;
      pos[k + 2] = spine[o + 2] + spine[o + 11] * xr + spine[o + 8] * hr;
    }
  }

  geometry.attributes.position.needsUpdate = true;
  geometry.computeVertexNormals();
}

/** Convenience: a fully built petal geometry. */
export function buildPetalGeometry(params, segU, segV) {
  const geometry = createPetalGeometry(segU, segV);
  updatePetalGeometry(geometry, { ...PETAL_DEFAULTS, ...params });
  return geometry;
}
