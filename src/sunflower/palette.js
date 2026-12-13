import * as THREE from 'three';

const c = (hex) => new THREE.Color(hex);

/** Sunflower, from the design board palette. */
export const SUN = {
  disc: c('#2B1606'),
  umber: c('#7A4310'),
  floret: c('#C9780F'),
  gold: c('#F2A007'),
  yellow: c('#FFC82E'),
  light: c('#FFE27A'),
  rim: c('#FFF3C4'),
  inner: c('#6E5A1A'),
  mid: c('#5A2E0C'),
  pollen: c('#FFE27A'),
};

export const SUN_GREEN = {
  deep: c('#2C4A1A'),
  mid: c('#4F7A2E'),
  light: c('#8DB45E'),
  pale: c('#C8DDB0'),
  hair: c('#DCE9CF'),
};

export const TWINE = c('#D9C08A');
