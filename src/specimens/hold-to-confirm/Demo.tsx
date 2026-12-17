"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { HoldToConfirm, type HoldToConfirmHandle } from "./HoldToConfirm";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const ref = useRef<HoldToConfirmHandle | null>(null);

  useEffect(() => {
    const handle = ref.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let cancelled = false;
    let timers: number[] = [];
    const clearTimers = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const runCycle = () => {
      clearTimers();
      if (cancelled) return;
      if (document.hidden) {
        timers.push(window.setTimeout(runCycle, 1000));
        return;
      }
      timers.push(
        window.setTimeout(() => {
          if (!cancelled && !document.hidden) handle?.startHold();
        }, 520)
      );
      timers.push(
        window.setTimeout(() => {
          if (!cancelled) runCycle();
        }, 3250)
      );
    };

    runCycle();
    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <HoldToConfirm ref={ref} disabled={!interactive} />
    </div>
  );
}
