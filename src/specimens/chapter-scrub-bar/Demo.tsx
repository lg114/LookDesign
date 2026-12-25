"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { ChapterScrubBar, type ChapterScrubBarHandle } from "./ChapterScrubBar";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const scrubRef = useRef<ChapterScrubBarHandle | null>(null);

  useEffect(() => {
    const handle = scrubRef.current;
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

      // Hover preview smoothly ahead, then scrub and snap magnetically onto Chapter 3 & Chapter 4
      at(() => scrubRef.current?.previewScrub(82, { dragging: false }), 240);
      at(() => scrubRef.current?.previewScrub(96, { dragging: true }), 920);
      at(() => scrubRef.current?.previewScrub(108, { dragging: true, snapDetent: true }), 1580);
      at(() => scrubRef.current?.previewScrub(142, { dragging: true }), 2520);
      at(() => scrubRef.current?.previewScrub(164, { dragging: true, snapDetent: true }), 3220);
      at(() => scrubRef.current?.previewScrub(null), 4200);
      at(() => scrubRef.current?.setTime(74), 5200);
      at(runCycle, 6400);
    };

    at(runCycle, 550);
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerOverCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[role='slider'], button")) stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-6 select-none"
    >
      <ChapterScrubBar ref={scrubRef} disabled={!interactive} />
    </div>
  );
}
