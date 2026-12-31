"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  PeelBackCornerCard,
  type PeelBackCornerCardHandle,
} from "./PeelBackCornerCard";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const cardRef = useRef<PeelBackCornerCardHandle | null>(null);

  useEffect(() => {
    const handle = cardRef.current;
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
      // 1) Gentle corner tease along a curved diagonal pull
      at(() => cardRef.current?.peekTo(164, 92), 340);
      // 2) Pull further across the card to show live 2D crease & invite key peeking out
      at(() => cardRef.current?.peekTo(76, 36), 1120);
      // 3) Commit full peel-off to reveal the invite key
      at(() => cardRef.current?.setPeeled(true), 2050);
      // 4) Hold briefly, then fold cardstock smoothly back down
      at(() => cardRef.current?.setPeeled(false), 3850);
      at(runCycle, 5250);
    };

    runCycle();
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-peel-interactive]")) {
          stopAutoDemo();
        }
      }}
      onFocusCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-peel-interactive]")) {
          stopAutoDemo();
        }
      }}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <PeelBackCornerCard ref={cardRef} disabled={!interactive} />
    </div>
  );
}
