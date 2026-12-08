/**
 * Pure animation functions: sums of slow sinusoids, so the motion is
 * continuous, organic and loops without seams.
 */
const TAU = Math.PI * 2;

/** Slow breathing cycle (9 s), -1..1. */
export function breathing(t) {
  return Math.sin((t * TAU) / 9);
}

/** Small independent sway of each flower around its stem point. */
export function sway(t, phase, amount = 1) {
  return {
    x: amount * (0.055 * Math.sin(t * 0.47 + phase) + 0.02 * Math.sin(t * 1.1 + phase * 2.3)),
    y: amount * (0.075 * Math.sin(t * 0.33 + phase * 1.7)),
  };
}

/** Very small camera drift. */
export function cameraDrift(t, amount = 1) {
  return {
    x: amount * 0.125 * Math.sin(t * 0.07),
    y: amount * 0.075 * Math.sin(t * 0.09 + 1.0),
  };
}

/** Reveal progress: the dots fly in from a scattered cloud (0 -> 1). */
export function reveal(t, duration = 3.6) {
  return Math.min(1, t / duration);
}
