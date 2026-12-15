import * as THREE from 'three';

const c = (hex) => new THREE.Color(hex);

/** White moth orchid, from the design board palette. */
export const ORCHID = {
  white: c('#FFFFFF'),
  petal: c('#F3ECF4'),
  blush: c('#F2C9DE'),
  shade: c('#B8A6C2'),
  vein: c('#D0287A'),
  lip: c('#C2186B'),
  lipDeep: c('#6E0C40'),
  gold: c('#F5C842'),
  column: c('#FFF6E8'),
};

export const ORCHID_GREEN = {
  deep: c('#173022'),
  leaf: c('#2F5A3A'),
  light: c('#6E9A62'),
  rib: c('#9CC08C'),
  spike: c('#6B5A3E'),
  bud: c('#C9D6A8'),
  root: c('#A9B79C'),
};
