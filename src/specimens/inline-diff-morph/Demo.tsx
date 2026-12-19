"use client";

import React, { useEffect, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { InlineDiffMorph, type DiffViewMode } from "./InlineDiffMorph";

const TOUR: readonly DiffViewMode[] = ["before", "diff", "after", "diff"];
const DELAYS: readonly number[] = [1100, 1750, 1250, 1400];

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [mode, setMode] = useState<DiffViewMode>("diff");

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setMode("diff");
      return;
    }

    let cancelled = false;
    let step = 0;
    let timerId: number | null = null;

    const tick = (waitMs: number) => {
      timerId = window.setTimeout(() => {
        timerId = null;
        if (cancelled) return;
        if (document.hidden) {
          tick(900);
          return;
        }
        const idx = step % TOUR.length;
        setMode(TOUR[idx]);
        step += 1;
        tick(DELAYS[idx]);
      }, waitMs);
    };

    tick(800);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <InlineDiffMorph
        mode={mode}
        disabled={!interactive}
        onModeChange={(next) => {
          stopAutoDemo();
          setMode(next);
        }}
      />
    </div>
  );
}
