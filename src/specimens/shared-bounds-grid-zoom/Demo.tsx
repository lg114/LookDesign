"use client";

import React, { useEffect, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { SharedBoundsGridZoom } from "./SharedBoundsGridZoom";

const DEMO_ORDER = [0, 3, 1, 2] as const;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setExpandedIndex(null);
      return;
    }

    let step = 0;
    let openPhase = true;
    let timerId: number | null = null;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        if (openPhase) {
          setExpandedIndex(DEMO_ORDER[step % DEMO_ORDER.length]);
          openPhase = false;
          schedule(1750);
        } else {
          setExpandedIndex(null);
          openPhase = true;
          step += 1;
          schedule(850);
        }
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
      <SharedBoundsGridZoom
        expandedIndex={expandedIndex}
        disabled={!interactive}
        onExpandedChange={(idx) => {
          stopAutoDemo();
          setExpandedIndex(idx);
        }}
      />
    </div>
  );
}
