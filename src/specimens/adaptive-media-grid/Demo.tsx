"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { AdaptiveMediaGrid, type AdaptiveMediaGridHandle } from "./AdaptiveMediaGrid";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const gridRef = useRef<AdaptiveMediaGridHandle | null>(null);

  useEffect(() => {
    const handle = gridRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let active = true;
    let step = 0;
    let timerId: number | null = null;

    const schedule = (waitMs: number) => {
      timerId = window.setTimeout(() => {
        timerId = null;
        if (!active) return;
        if (document.hidden) {
          schedule(900);
          return;
        }

        const g = gridRef.current;
        if (!g) return;
        const beat = step % 6;
        step += 1;

        if (beat === 0) {
          g.changeCount(1, false);
          schedule(1050);
        } else if (beat === 1) {
          g.changeCount(2, false);
          schedule(1150);
        } else if (beat === 2) {
          g.changeCount(3, false);
          schedule(1150);
        } else if (beat === 3) {
          g.promoteSlotToHero(2, false);
          schedule(1250);
        } else if (beat === 4) {
          g.changeCount(4, false);
          schedule(1350);
        } else {
          g.changeCount(3, false);
          schedule(1200);
        }
      }, waitMs);
    };

    schedule(860);
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 select-none"
    >
      <AdaptiveMediaGrid ref={gridRef} disabled={!interactive} />
    </div>
  );
}
