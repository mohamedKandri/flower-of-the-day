import * as THREE from 'three';

const c = (hex) => new THREE.Color(hex);

/** Blue bearded iris (tomorrow's flower), from the design board palette. */
export const IRIS = {
  deep: c('#24105E'),
  violet: c('#4A2AB8'),
  blue: c('#6F7CF2'),
  light: c('#B9C2FF'),
  rim: c('#E6E9FF'),
  signal: c('#F3F0FF'),
  vein: c('#2A0E70'),
  style: c('#C9CEFF'),
  beard: c('#F7B928'),
  beardDeep: c('#E0861C'),
  beardTip: c('#FFF1C2'),
  hair: c('#D9DEFF'),
};

export const IRIS_FADED = {
  base: c('#5E4A6E'),
  pale: c('#8E7A9C'),
  brown: c('#6E5236'),
  hair: c('#C7B6D2'),
};

export const IRIS_GREEN = {
  deep: c('#1E4A3C'),
  mid: c('#3F8069'),
  light: c('#79B39A'),
  pale: c('#A9D3BE'),
};

export const TIE = c('#F7B928');
