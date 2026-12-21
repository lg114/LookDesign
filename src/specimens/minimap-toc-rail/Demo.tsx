"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { MinimapTocRail, type MinimapTocRailHandle } from "./MinimapTocRail";

const TOUR_STEPS = [0, 1, 2, 3, 4, 5, 3, 0] as const;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const railRef = useRef<MinimapTocRailHandle | null>(null);

  useEffect(() => {
    const handle = railRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    let hideTimerId: number | null = null;
    let step = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        if (document.hidden) {
          schedule(900);
          return;
        }
        const target = TOUR_STEPS[step % TOUR_STEPS.length];
        railRef.current?.setPreviewIndex(target, true);
        step += 1;
        if (step % TOUR_STEPS.length === 0) {
          hideTimerId = window.setTimeout(() => {
            hideTimerId = null;
            if (!cancelled) railRef.current?.setPreviewIndex(null, false);
          }, 900);
          schedule(1800);
        } else {
          schedule(780);
        }
      }, delayMs);
    };

    schedule(600);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (hideTimerId !== null) window.clearTimeout(hideTimerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onPointerOverCapture={(e) => {
        if (interactive && e.pointerType !== "touch" && (e.target as Element)?.closest?.("nav")) {
          stopAutoDemo();
        }
      }}
      onWheelCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <MinimapTocRail ref={railRef} disabled={!interactive} />
    </div>
  );
}
