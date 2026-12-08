import * as THREE from 'three';

const c = (hex) => new THREE.Color(hex);

/** Stargazer-type oriental lily, as in the reference video. */
export const LILY = {
  throat: c('#7A0628'),
  crimsonDeep: c('#A0103E'),
  crimson: c('#D81D5A'),
  pink: c('#EE4F86'),
  rim: c('#FFD9E8'),
  tip: c('#F27AA4'),
  spot: c('#5C0420'),
  spotLight: c('#8E0F37'),
  star: c('#D4E25A'),
  starGold: c('#F0CF45'),
  hair: c('#FFC6DC'),
  hairTip: c('#FFFFFF'),
};

export const CENTER = {
  filament: c('#B7D74A'),
  filamentPale: c('#DDEB9A'),
  anther: c('#E0761E'),
  antherDark: c('#B4511A'),
  pistil: c('#9CC43C'),
  stigma: c('#5E8E28'),
};

export const WILTED = {
  base: c('#C9CC63'),
  pale: c('#E5DD94'),
  blush: c('#D8A0B0'),
  brown: c('#7E5A2C'),
  hair: c('#F3D3DE'),
};

export const GREEN = {
  deep: c('#1F5A22'),
  mid: c('#3E8A2E'),
  light: c('#6FB043'),
  pale: c('#B7D46A'),
  budTip: c('#CDDB72'),
};

export const BAND = c('#2F6FD8');
export const STREAK = c('#E9E4F2');
