"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { TearOffTicket, type TearOffTicketHandle } from "./TearOffTicket";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const ref = useRef<TearOffTicketHandle | null>(null);

  useEffect(() => {
    const handle = ref.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.snap(false);
      return;
    }

    let cancelled = false;
    let demoTimer: number | null = null;

    const schedule = (delayMs: number, fn: () => void) => {
      demoTimer = window.setTimeout(() => {
        demoTimer = null;
        if (cancelled) return;
        if (document.hidden) {
          schedule(900, fn);
          return;
        }
        fn();
      }, delayMs);
    };

    let cycleIdx = 0;
    const runCycle = () => {
      handle?.tear(cycleIdx % 2 === 0 ? "down" : "up");
      cycleIdx += 1;
      schedule(2350, () => {
        handle?.reset();
        schedule(1150, runCycle);
      });
    };

    schedule(680, runCycle);
    return () => {
      cancelled = true;
      if (demoTimer !== null) window.clearTimeout(demoTimer);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <TearOffTicket ref={ref} disabled={!interactive} />
    </div>
  );
}
