"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { InlineFootnotePeek, type InlineFootnotePeekHandle } from "./InlineFootnotePeek";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const peekRef = useRef<InlineFootnotePeekHandle | null>(null);

  useEffect(() => {
    const handle = peekRef.current;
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

      // Open footnote 1 -> fly smoothly to footnote 2 -> fold back to quiet prose
      at(() => peekRef.current?.previewIndex(0), 280);
      at(() => peekRef.current?.previewIndex(1), 2050);
      at(() => peekRef.current?.previewIndex(null), 3950);
      at(runCycle, 5350);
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
        if ((e.target as HTMLElement | null)?.closest("button, p")) stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-5 select-none"
    >
      <InlineFootnotePeek ref={peekRef} disabled={!interactive} />
    </div>
  );
}
