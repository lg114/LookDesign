"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  ProgressPagination,
  type CarouselSlide,
  type ProgressPaginationHandle,
} from "./ProgressPagination";

const SLIDES: readonly CarouselSlide[] = [
  { id: "tokyo", label: "Tokyo", imageUrl: "/slides/tokyo.jpg" },
  { id: "paris", label: "Paris", imageUrl: "/slides/paris.jpg" },
  { id: "new-york", label: "New York", imageUrl: "/slides/new-york.jpg" },
  { id: "seoul", label: "Seoul", imageUrl: "/slides/seoul.jpg" },
  { id: "london", label: "London", imageUrl: "/slides/london.jpg" },
];

const INITIAL_INDEX = 1;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const carouselRef = useRef<ProgressPaginationHandle | null>(null);

  // Autonomous gallery choreography: glide serenely through cities when idle
  useEffect(() => {
    const handle = carouselRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.goTo(INITIAL_INDEX, true);
      return;
    }

    let timerId: number | null = null;
    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        const c = carouselRef.current;
        if (!document.hidden && c && !c.isDragging()) {
          c.goTo((c.getTargetIndex() + 1) % SLIDES.length);
        }
        schedule(2400);
      }, delayMs);
    };

    schedule(950);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <ProgressPagination
        ref={carouselRef}
        slides={SLIDES}
        defaultIndex={INITIAL_INDEX}
        ariaLabel="City photography carousel"
        disabled={!interactive}
        onInteract={stopAutoDemo}
        className="w-[clamp(216px,66cqi,268px)]"
      />
    </div>
  );
}
