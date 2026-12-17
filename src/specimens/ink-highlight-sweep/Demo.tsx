"use client";

import React, { useEffect, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { InkHighlightSweep } from "./InkHighlightSweep";

const KEYWORD_COUNT = 3;
const AUTO_ADVANCE_MS = 1850;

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
        setActiveIndex(step);
      }
      intervalId = window.setInterval(() => {
        if (!document.hidden) {
          step = (step + 1) % KEYWORD_COUNT;
          setActiveIndex(step);
        }
      }, AUTO_ADVANCE_MS);
    }, 650);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-5 select-none">
      <InkHighlightSweep
        activeIndex={activeIndex}
        disabled={!interactive}
        style={{ fontSize: "clamp(14.5px, 5.2cqi, 16.5px)" }}
        onSelect={(idx) => {
          stopAutoDemo();
          setActiveIndex(idx);
        }}
      />
    </div>
  );
}
