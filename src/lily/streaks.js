import * as THREE from 'three';
import { LineBuilder } from './cloud.js';
import { STREAK } from './palette.js';

/**
 * Faint horizontal light streaks behind the bouquet, like the long-exposure
 * smears in the reference. Concentrated in a band down the middle.
 */
export function buildStreaks(rng, bounds, count) {
  const lines = new LineBuilder(rng);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const w = bounds.max.x - bounds.min.x;
  const h = bounds.max.y - bounds.min.y;
  const cx = (bounds.min.x + bounds.max.x) / 2;
  for (let i = 0; i < count; i++) {
    // gaussian-ish spread around the centre column
    const gx = (rng() + rng() + rng() - 1.5) / 1.5;
    const x = cx + gx * w * 0.34;
    const y = bounds.min.y + h * (0.15 + 0.7 * rng());
    const len = w * (0.08 + 0.32 * Math.pow(rng(), 1.5));
    const z = bounds.min.z - 0.05 - rng() * 0.25;
    a.set(x - len / 2, y, z);
    b.set(x + len / 2, y + (rng() - 0.5) * 0.004, z);
    const alpha = 0.08 + 0.42 * Math.pow(rng(), 2);
    lines.add(a, b, STREAK, alpha, STREAK, alpha * (0.3 + 0.7 * rng()), 0.35 + rng() * 0.5);
  }
  return lines.build();
}
