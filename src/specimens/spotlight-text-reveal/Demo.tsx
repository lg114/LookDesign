"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { SpotlightTextReveal, type SpotlightTextRevealHandle } from "./SpotlightTextReveal";

const AUTO_CYCLE_MS = 4200;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const ref = useRef<SpotlightTextRevealHandle | null>(null);

  useEffect(() => {
    const handle = ref.current;
    if (!runAutoDemo) {
      if (!userTookControl) {
        handle?.setNormalizedSpotlight(null);
      }
      return;
    }

    let rafId = 0;
    const startTs = performance.now();
    let hiddenAt: number | null = null;
    let totalPaused = 0;

    const tick = (now: number) => {
      if (document.hidden) {
        if (hiddenAt === null) hiddenAt = now;
        rafId = 0;
        return;
      }
      const elapsed = Math.max(0, now - startTs - totalPaused);
      const theta = (elapsed / AUTO_CYCLE_MS) * Math.PI * 2;
      handle?.setNormalizedSpotlight({
        nx: 0.5 + 0.38 * Math.sin(theta),
        ny: 0.5 + 0.26 * Math.sin(theta * 2) * 0.85,
        radius: 98 + 8 * Math.cos(theta),
      });
      rafId = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
        if (hiddenAt === null) hiddenAt = performance.now();
      } else {
        if (hiddenAt !== null) {
          totalPaused += Math.max(0, performance.now() - hiddenAt);
          hiddenAt = null;
        }
        if (!rafId) rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    if (!document.hidden) rafId = requestAnimationFrame(tick);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (rafId) cancelAnimationFrame(rafId);
      handle?.setNormalizedSpotlight(null);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerMove={(e) => {
        if (!interactive || e.pointerType === "touch") return;
        stopAutoDemo();
        ref.current?.setPointerCoordinate(e.clientX, e.clientY);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "touch") return;
        ref.current?.setNormalizedSpotlight(null);
      }}
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <SpotlightTextReveal
        ref={ref}
        disabled={!interactive}
        fontFamily='"Google Sans Flex Variable", var(--font-sans)'
        style={{ fontSize: "clamp(30px, 9.8cqi, 42px)" }}
      />
    </div>
  );
}
