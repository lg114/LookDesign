"use client";

import { useEffect, useState } from "react";

/**
 * Tracks the user's `prefers-reduced-motion: reduce` media preference.
 * Defaults to `false` on SSR to keep initial hydration deterministic and syncs on mount.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return reduced;
}
