"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { clamp } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { SpringReorderList, type SpringReorderListHandle } from "./SpringReorderList";

const ROW_STEP = 48;
const MOVES: ReadonlyArray<readonly [number, number]> = [
  [0, 2],
  [3, 1],
  [2, 0],
  [1, 3],
];

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );
  const listRef = useRef<SpringReorderListHandle | null>(null);
  const reducedRef = useRef(reducedMotion);
  const stepRef = useRef(0);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const handle = listRef.current;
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

    const runMove = () => {
      if (!active) return;
      const l = listRef.current;
      if (!l) return;

      const [fromSlot, toSlot] = MOVES[stepRef.current % MOVES.length];
      stepRef.current += 1;

      if (reducedRef.current) {
        l.stepSlot(fromSlot, toSlot);
        schedule(runMove, 1600);
        return;
      }

      const itemIdx = l.liftSlot(fromSlot);
      if (itemIdx < 0) return;

      const startY = fromSlot * ROW_STEP;
      const endY = toSlot * ROW_STEP;
      const direction = endY > startY ? 1 : -1;

      schedule(() => {
        if (!active) return;
        const startTs = performance.now();
        const glideDuration = 820;

        const animateGlide = (now: number) => {
          if (!active) return;
          const t = clamp((now - startTs) / glideDuration, 0, 1);
          const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          const y = startY + (endY - startY) * eased;
          const rotate = direction * Math.sin(t * Math.PI) * 0.9;
          const desiredSlot = clamp(Math.round(y / ROW_STEP), 0, 3);

          listRef.current?.glideItem(itemIdx, y, rotate, desiredSlot);

          if (t < 1) {
            demoRaf = window.requestAnimationFrame(animateGlide);
          } else {
            demoRaf = 0;
            schedule(() => {
              if (!active) return;
              listRef.current?.dropItem(itemIdx);
              schedule(runMove, 1300);
            }, 140);
          }
        };

        demoRaf = window.requestAnimationFrame(animateGlide);
      }, 150);
    };

    schedule(runMove, 720);

    return () => {
      active = false;
      clearAll();
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <SpringReorderList ref={listRef} disabled={!interactive} />
    </div>
  );
}
