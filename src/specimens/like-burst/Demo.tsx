"use client";

import React, { useEffect, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { LikeBurst } from "./LikeBurst";

const INITIAL_COUNT = 999;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [state, setState] = useState({ liked: false, count: INITIAL_COUNT });

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setState({ liked: false, count: INITIAL_COUNT });
      }
      return;
    }

    let timerId: number | null = null;
    let phase = 0;

    const scheduleNext = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (!document.hidden) {
          const nextLiked = phase % 2 === 0;
          setState({ liked: nextLiked, count: nextLiked ? INITIAL_COUNT + 1 : INITIAL_COUNT });
          phase += 1;
          scheduleNext(nextLiked ? 1750 : 1150);
        } else {
          scheduleNext(1000);
        }
      }, delayMs);
    };

    scheduleNext(520);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative isolate flex h-full w-full items-center justify-center overflow-hidden select-none">
      <LikeBurst
        liked={state.liked}
        count={state.count}
        disabled={!interactive}
        onChange={(nextLiked, nextCount) => {
          stopAutoDemo();
          setState({ liked: nextLiked, count: nextCount });
        }}
      />
    </div>
  );
}
