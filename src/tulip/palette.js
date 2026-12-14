import * as THREE from 'three';

const c = (hex) => new THREE.Color(hex);

/** Deep purple tulip, from the design board palette. */
export const TULIP = {
  deep: c('#1E0838'),
  aubergine: c('#3A1060'),
  purple: c('#6A2A9C'),
  violet: c('#9B5CCB'),
  light: c('#C9A2E8'),
  rim: c('#EAD9FA'),
  star: c('#14102E'),
  stamen: c('#1A1424'),
  pistil: c('#D8E6B8'),
};

export const TULIP_GREEN = {
  deep: c('#24443E'),
  mid: c('#4F7F78'),
  light: c('#7FA89E'),
  pale: c('#B4D3C8'),
  stem: c('#5E8F78'),
};

export const BAND = c('#C9A2E8');
