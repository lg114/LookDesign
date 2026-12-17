"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { WordRoll } from "./WordRoll";

const WORDS = ["effortless", "tactile", "fluid", "precise"] as const;
const AUTO_ADVANCE_MS = 2150;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [activeIndex, setActiveIndex] = useState(0);
  const indexRef = useRef(0);

  useEffect(() => {
    indexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        indexRef.current = 0;
        setActiveIndex(0);
      }
      return;
    }

    let timerId: number | null = null;
    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        const next = (indexRef.current + 1) % WORDS.length;
        indexRef.current = next;
        setActiveIndex(next);
        schedule(AUTO_ADVANCE_MS);
      }, delayMs);
    };

    schedule(680);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <WordRoll
        words={WORDS}
        activeIndex={activeIndex}
        intervalMs={0}
        disabled={!interactive}
        style={{ fontSize: "clamp(18px, 6cqi, 21px)" }}
        onActiveIndexChange={(next) => {
          stopAutoDemo();
          indexRef.current = next;
          setActiveIndex(next);
        }}
      />
    </div>
  );
}
