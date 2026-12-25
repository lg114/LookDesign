"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  MiddleEllipsisReveal,
  type MiddleEllipsisRevealHandle,
} from "./MiddleEllipsisReveal";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const revealRef = useRef<MiddleEllipsisRevealHandle | null>(null);

  useEffect(() => {
    const handle = revealRef.current;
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

      // Unzip smoothly -> pause to read full filename -> subtle copied check -> zip back closed
      at(() => revealRef.current?.previewExpanded(true), 320);
      at(() => revealRef.current?.previewCopied(), 1850);
      at(() => revealRef.current?.previewExpanded(false), 3350);
      at(runCycle, 4950);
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
        if ((e.target as HTMLElement | null)?.closest("button")) stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <MiddleEllipsisReveal ref={revealRef} disabled={!interactive} />
    </div>
  );
}
