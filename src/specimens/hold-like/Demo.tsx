"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { HoldLike, type HoldLikeHandle } from "./HoldLike";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const ref = useRef<HoldLikeHandle | null>(null);

  useEffect(() => {
    const handle = ref.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let timers: number[] = [];
    const clearTimers = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const runCycle = () => {
      clearTimers();
      if (document.hidden) {
        timers.push(window.setTimeout(runCycle, 1200));
        return;
      }
      timers.push(window.setTimeout(() => {
        if (!document.hidden) handle?.startHold();
      }, 480));
      timers.push(window.setTimeout(() => {
        handle?.stopHold();
      }, 1750));
      timers.push(window.setTimeout(() => {
        if (!document.hidden) handle?.reset();
        runCycle();
      }, 3300));
    };

    runCycle();
    return () => {
      clearTimers();
      handle?.stopHold();
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative isolate flex h-full w-full flex-col items-center justify-center overflow-hidden select-none"
    >
      <HoldLike ref={ref} disabled={!interactive} />
    </div>
  );
}
