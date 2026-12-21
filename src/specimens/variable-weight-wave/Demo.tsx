"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { VariableWeightWave, type VariableWeightWaveHandle } from "./VariableWeightWave";

const WORD_LEN = "Kinetic".length;
const AUTO_CYCLE_MS = 3200;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const ref = useRef<VariableWeightWaveHandle | null>(null);

  useEffect(() => {
    const handle = ref.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.setWaveFocus(null);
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
      const phase = (elapsed % AUTO_CYCLE_MS) / AUTO_CYCLE_MS;
      if (phase < 0.72) {
        const u = phase / 0.72;
        handle?.setWaveFocus({
          pos: -1.6 + (WORD_LEN + 2.2) * u,
          amp: Math.sin(u * Math.PI) * 0.92,
          sigma: 1.1,
        });
      } else {
        handle?.setWaveFocus(null);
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
      handle?.setWaveFocus(null);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerMoveCapture={(e) => {
        if (interactive && e.pointerType !== "touch") stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <VariableWeightWave
        ref={ref}
        disabled={!interactive}
        fontFamily='"Google Sans Flex Variable", var(--font-sans)'
        style={{ fontSize: "clamp(38px, 10.5cqi, 68px)" }}
      />
    </div>
  );
}
