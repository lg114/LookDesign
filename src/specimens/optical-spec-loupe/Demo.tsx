"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { OpticalSpecLoupe, type OpticalSpecLoupeHandle } from "./OpticalSpecLoupe";

const AUTO_CYCLE_MS = 5600;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const loupeRef = useRef<OpticalSpecLoupeHandle | null>(null);

  useEffect(() => {
    const handle = loupeRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) {
        handle?.setNormalizedLoupe(null);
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
      const t = (elapsed % AUTO_CYCLE_MS) / AUTO_CYCLE_MS;

      // Smooth figure-8 sweep across "Typography" then brief rest before repeating
      if (t > 0.84) {
        handle?.setNormalizedLoupe(null);
      } else {
        const u = t / 0.84;
        const angle = u * Math.PI * 2;
        const nx = 0.5 + 0.28 * Math.sin(angle - Math.PI / 2);
        const ny = 0.45 + 0.065 * Math.sin(angle * 2);
        handle?.setNormalizedLoupe({ nx, ny, zoom: 1.72 });
      }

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
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerMoveCapture={(e) => {
        if (!interactive || e.pointerType === "touch") return;
        stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
    >
      <OpticalSpecLoupe ref={loupeRef} disabled={!interactive} />
    </div>
  );
}
