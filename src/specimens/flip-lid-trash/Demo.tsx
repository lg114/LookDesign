"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { FlipLidTrash, type FlipLidTrashHandle } from "./FlipLidTrash";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const trashRef = useRef<FlipLidTrashHandle | null>(null);

  useEffect(() => {
    const handle = trashRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) {
        handle?.setHoverPreview(false);
      }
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
        timers.push(window.setTimeout(runCycle, 900));
        return;
      }

      // Practical hover lift -> crisp click snap -> calm rest
      trashRef.current?.setHoverPreview(true);
      timers.push(
        window.setTimeout(() => {
          if (cancelled) return;
          trashRef.current?.trigger();
        }, 560)
      );
      timers.push(
        window.setTimeout(() => {
          if (cancelled) return;
          trashRef.current?.setHoverPreview(false);
        }, 1250)
      );

      timers.push(
        window.setTimeout(() => {
          if (!cancelled) runCycle();
        }, 2350)
      );
    };

    timers.push(window.setTimeout(runCycle, 550));
    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
    >
      <FlipLidTrash ref={trashRef} size={48} disabled={!interactive} />
    </div>
  );
}
