export const clamp = (v: number, min: number, max: number) =>
  v < min ? min : v > max ? max : v;

export const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t);

export const springDamp = (stiffness: number, zeta: number) =>
  2 * Math.sqrt(stiffness) * zeta;

export const stepDt = (now: number, lastTs: number) =>
  lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;

export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
