"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { RangeScrubSparkline, type RangeScrubSparklineHandle } from "./RangeScrubSparkline";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const sparkRef = useRef<RangeScrubSparklineHandle | null>(null);

  useEffect(() => {
    const handle = sparkRef.current;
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

      // 1) Hover glide along curve
      at(() => sparkRef.current?.previewHover(0.22), 260);
      at(() => sparkRef.current?.previewHover(0.56), 920);
      // 2) Pull crimson pullback range (Oct 6 peak -> Oct 10 dip)
      at(() => sparkRef.current?.previewRange(5 / 23, 9 / 23), 1780);
      // 3) Pull emerald rally range (Oct 10 dip -> Oct 24 close)
      at(() => sparkRef.current?.previewHover(9 / 23), 3050);
      at(() => sparkRef.current?.previewRange(9 / 23, 21 / 23), 3550);
      at(() => sparkRef.current?.previewRange(9 / 23, 1), 4350);
      // 4) Release cleanly back to rest
      at(() => sparkRef.current?.previewHover(null), 5500);
      at(runCycle, 6750);
    };

    at(runCycle, 450);
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerOverCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-sparkline-interactive]")) stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-5 select-none"
    >
      <RangeScrubSparkline ref={sparkRef} disabled={!interactive} />
    </div>
  );
}
