"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { clamp } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { SwipeToArchiveRow, type SwipeToArchiveRowHandle } from "./SwipeToArchiveRow";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );
  const swipeRef = useRef<SwipeToArchiveRowHandle | null>(null);
  const reducedRef = useRef(reducedMotion);
  const nextIndexRef = useRef(0);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const handle = swipeRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) {
        handle?.reset();
      }
      return;
    }

    let active = true;
    let demoTimer: number | null = null;
    let demoRaf = 0;

    const clearAll = () => {
      if (demoTimer !== null) {
        window.clearTimeout(demoTimer);
        demoTimer = null;
      }
      if (demoRaf !== 0) {
        window.cancelAnimationFrame(demoRaf);
        demoRaf = 0;
      }
    };

    const schedule = (fn: () => void, ms: number) => {
      demoTimer = window.setTimeout(() => {
        demoTimer = null;
        if (!active) return;
        if (document.hidden) {
          schedule(fn, 900);
          return;
        }
        fn();
      }, ms);
    };

    const runCycle = () => {
      if (!active) return;
      const s = swipeRef.current;
      if (!s) return;

      const idx = nextIndexRef.current % 3;
      nextIndexRef.current += 1;

      if (reducedRef.current) {
        s.archive(idx, false);
        schedule(() => {
          if (!active) return;
          swipeRef.current?.restoreLast(false);
          schedule(runCycle, 1100);
        }, 1450);
        return;
      }

      s.beginDemoPull(idx);
      const startTs = performance.now();
      const pullDuration = 720;
      const targetPull = -142;

      const animatePull = (now: number) => {
        if (!active) return;
        const t = clamp((now - startTs) / pullDuration, 0, 1);
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        swipeRef.current?.setDemoPullX(idx, eased * targetPull);

        if (t < 1) {
          demoRaf = window.requestAnimationFrame(animatePull);
        } else {
          demoRaf = 0;
          schedule(() => {
            if (!active) return;
            swipeRef.current?.archive(idx, false, -320);
            schedule(() => {
              if (!active) return;
              swipeRef.current?.restoreLast(false);
              schedule(runCycle, 1250);
            }, 1450);
          }, 280);
        }
      };

      demoRaf = window.requestAnimationFrame(animatePull);
    };

    schedule(runCycle, 760);

    return () => {
      active = false;
      clearAll();
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 select-none"
    >
      <SwipeToArchiveRow
        ref={swipeRef}
        disabled={!interactive}
        className="w-full max-w-[480px]"
      />
    </div>
  );
}
