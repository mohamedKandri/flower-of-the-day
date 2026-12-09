import * as THREE from 'three';

const c = (hex) => new THREE.Color(hex);

/** Red field poppy, from the design board palette. */
export const POPPY = {
  deep: c('#3A0208'),
  crimson: c('#A8101E'),
  scarlet: c('#E8261C'),
  light: c('#FF8A5C'),
  rim: c('#FFD2BC'),
  blotch: c('#0E0306'),
  stamen: c('#2A1838'),
  anther: c('#2E2448'),
  pollen: c('#9C8FC4'),
  pod: c('#A9C48A'),
  podLight: c('#D8E6B8'),
  crown: c('#4A3A5E'),
  ray: c('#3A1C4A'),
};

export const POPPY_GREEN = {
  deep: c('#2E4A26'),
  mid: c('#5E7F4A'),
  light: c('#8FAF78'),
  pale: c('#C9DDB4'),
  hair: c('#DCE9CF'),
};

export const RAFFIA = c('#E9D7B0');
