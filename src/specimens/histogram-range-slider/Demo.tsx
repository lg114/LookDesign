"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { HistogramRangeSlider, type HistogramRangeSliderHandle } from "./HistogramRangeSlider";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const sliderRef = useRef<HistogramRangeSliderHandle | null>(null);

  useEffect(() => {
    const handle = sliderRef.current;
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

      // 1) Tighten left thumb inward
      at(() => sliderRef.current?.setRange([110, 210], { highlight: "lo" }), 520);
      // 2) Pull right thumb close -> bubbles smoothly merge into $110–$130
      at(() => sliderRef.current?.setRange([110, 130], { highlight: "hi" }), 1580);
      // 3) Pan the merged window across the distribution
      at(() => sliderRef.current?.setRange([170, 190], { highlight: "range" }), 2920);
      // 4) Split back open cleanly to default range
      at(() => sliderRef.current?.setRange([50, 210], { highlight: null }), 4240);
      at(runCycle, 6000);
    };

    at(runCycle, 420);
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-slider-interactive]")) stopAutoDemo();
      }}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-5 select-none"
    >
      <HistogramRangeSlider ref={sliderRef} disabled={!interactive} />
    </div>
  );
}
