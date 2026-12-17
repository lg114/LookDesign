export const clamp = (v: number, min: number, max: number) =>
  v < min ? min : v > max ? max : v;

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t);

export const springDamp = (stiffness: number, zeta: number) =>
  2 * Math.sqrt(stiffness) * zeta;

/** Semi-implicit Euler 2nd-order damped spring integrator. */
export function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
  return [value + nextVel * dt, nextVel];
}

export const stepDt = (now: number, lastTs: number) =>
  lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;

export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function capturePointer(el: HTMLElement, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Ignore synthetic or non-active pointer capture errors
  }
}

export function releasePointer(el: HTMLElement, pointerId: number) {
  try {
    if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
  } catch {
    // Ignore release errors when pointer already disengaged
  }
}

/** Truncates downward so abbreviated counts never round up prematurely (always <= 5 chars). */
export function formatCompactCount(count: number, hideZero = false): string {
  if (count <= 0) return hideZero ? "" : "0";
  if (count < 1000) return String(count);
  if (count < 100_000) {
    const tenths = Math.floor(count / 100);
    return tenths % 10 === 0 ? `${tenths / 10}K` : `${(tenths / 10).toFixed(1)}K`;
  }
  if (count < 1_000_000) return `${Math.floor(count / 1000)}K`;
  if (count < 100_000_000) {
    const tenths = Math.floor(count / 100_000);
    return tenths % 10 === 0 ? `${tenths / 10}M` : `${(tenths / 10).toFixed(1)}M`;
  }
  return `${Math.floor(count / 1_000_000)}M`;
}
