"use client";

import React, { useEffect, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { DragScrubDateRange } from "./DragScrubDateRange";

const INITIAL_START = 9;
const INITIAL_END = 14;
const KEYFRAMES: readonly [number, number][] = [
  [9, 17],
  [11, 17],
  [4, 11],
  [9, 14],
];

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [range, setRange] = useState<[number, number]>([INITIAL_START, INITIAL_END]);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setRange([INITIAL_START, INITIAL_END]);
      return;
    }

    let step = 0;
    let timerId: number | null = null;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        setRange(KEYFRAMES[step % KEYFRAMES.length]);
        step += 1;
        schedule(1650);
      }, delayMs);
    };

    schedule(680);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative h-full w-full"
    >
      <DragScrubDateRange
        startDay={range[0]}
        endDay={range[1]}
        disabled={!interactive}
        onRangeChange={(s, e) => {
          stopAutoDemo();
          setRange([s, e]);
        }}
      />
    </div>
  );
}
