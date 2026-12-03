"use client";

import { useCallback, useEffect, useState } from "react";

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

/** Shared auto-demo lifecycle for interactive specimens: yields immediately on user input and resets on card return. */
export function useAutoDemo(playing: boolean, interactive: boolean) {
  const reducedMotion = usePrefersReducedMotion();
  const [tookControl, setTookControl] = useState(false);

  useEffect(() => {
    if (!interactive) setTookControl(false);
  }, [interactive]);

  const stopAutoDemo = useCallback(() => setTookControl(true), []);
  return {
    reducedMotion,
    userTookControl: tookControl,
    runAutoDemo: playing && !reducedMotion && (!interactive || !tookControl),
    stopAutoDemo,
  };
}
