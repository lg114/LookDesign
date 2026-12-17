"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

let sharedMq: MediaQueryList | null = null;
const listeners = new Set<() => void>();

function getMediaQuery(): MediaQueryList | null {
  if (typeof window === "undefined") return null;
  if (!sharedMq) {
    sharedMq = window.matchMedia(REDUCED_MOTION_QUERY);
  }
  return sharedMq;
}

function handleMediaChange() {
  listeners.forEach((listener) => listener());
}

function subscribeReducedMotion(listener: () => void): () => void {
  const mq = getMediaQuery();
  if (!mq) return () => {};
  if (listeners.size === 0) {
    mq.addEventListener("change", handleMediaChange);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      mq.removeEventListener("change", handleMediaChange);
    }
  };
}

function getReducedMotionSnapshot(): boolean {
  return getMediaQuery()?.matches ?? false;
}

function getServerReducedMotionSnapshot(): boolean {
  return false;
}

/** Shared single-listener subscription to prefers-reduced-motion across all mounted specimens. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getServerReducedMotionSnapshot
  );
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
