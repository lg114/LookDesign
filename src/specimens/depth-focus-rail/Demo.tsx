"use client";

import React, { useEffect, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { DepthFocusRail } from "./DepthFocusRail";

const INITIAL_INDEX = 2;
const DEMO_ORDER = [3, 1, 2] as const;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [activeIndex, setActiveIndex] = useState(INITIAL_INDEX);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setActiveIndex(INITIAL_INDEX);
      }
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
        setActiveIndex(DEMO_ORDER[step % DEMO_ORDER.length]);
        step += 1;
        schedule(1950);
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
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
    >
      <DepthFocusRail
        selectedIndex={activeIndex}
        cardWidth={132}
        cardHeight={154}
        primaryStep={118}
        disabled={!interactive}
        onSelect={(idx) => {
          stopAutoDemo();
          setActiveIndex(idx);
        }}
      />
    </div>
  );
}
