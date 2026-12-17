import * as THREE from 'three';

const c = (hex) => new THREE.Color(hex);

/** Cherry blossom, from the design board palette. */
export const CHERRY = {
  petal: c('#FBE3EC'),
  white: c('#FFF6F9'),
  pink: c('#F4B6CC'),
  heart: c('#D9487A'),
  stamen: c('#E8829F'),
  anther: c('#F6D36B'),
  bud: c('#EFA0BE'),
};

export const BARK = {
  dark: c('#1E1210'),
  mid: c('#3A2420'),
  light: c('#6A4A40'),
  leaf: c('#7FA35A'),
  leafLight: c('#B6D08E'),
  ribbon: c('#F4B6CC'),
};
