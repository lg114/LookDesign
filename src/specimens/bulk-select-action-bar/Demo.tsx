"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { BulkSelectActionBar, type BulkSelectActionBarHandle } from "./BulkSelectActionBar";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const barRef = useRef<BulkSelectActionBarHandle | null>(null);

  useEffect(() => {
    const handle = barRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let cancelled = false;
    const timers: number[] = [];
    const at = (fn: () => void, ms: number) => {
      timers.push(
        window.setTimeout(() => {
          if (!cancelled) fn();
        }, ms)
      );
    };

    const runCycle = () => {
      if (cancelled) return;
      if (document.hidden) {
        at(runCycle, 900);
        return;
      }

      // 1) Check first item -> floating action island rises ("1 selected")
      at(() => barRef.current?.toggleItem("tokens"), 480);
      // 2) Check third item -> odometer count rolls 1 -> 2
      at(() => barRef.current?.toggleItem("billing"), 1380);
      // 3) Archive selected -> rows collapse together & same island morphs into Undo pill
      at(() => barRef.current?.triggerAction("archive"), 2460);
      // 4) Click Undo -> rows glide smoothly back into place
      at(() => barRef.current?.triggerUndo(), 4480);
      at(runCycle, 6500);
    };

    at(runCycle, 420);
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-bulk-interactive]")) stopAutoDemo();
      }}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <BulkSelectActionBar ref={barRef} disabled={!interactive} />
    </div>
  );
}
