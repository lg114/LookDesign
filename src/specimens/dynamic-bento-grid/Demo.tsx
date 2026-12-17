"use client";

import React, { useEffect, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { DynamicBentoGrid } from "./DynamicBentoGrid";

const DEMO_ORDER = [0, 1, 3, 2] as const;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setActiveIndex(0);
      return;
    }

    let step = 0;
    let intervalId: number | null = null;
    const startTimer = window.setTimeout(() => {
      if (!document.hidden) {
        step = 1;
        setActiveIndex(DEMO_ORDER[step]);
      }
      intervalId = window.setInterval(() => {
        if (!document.hidden) {
          step = (step + 1) % DEMO_ORDER.length;
          setActiveIndex(DEMO_ORDER[step]);
        }
      }, 1750);
    }, 600);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <DynamicBentoGrid
        value={activeIndex}
        disabled={!interactive}
        onChange={(idx) => {
          stopAutoDemo();
          setActiveIndex(idx);
        }}
      />
    </div>
  );
}
