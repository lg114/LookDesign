"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { StackedCardDeck, type StackedCardDeckHandle } from "./StackedCardDeck";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const deckRef = useRef<StackedCardDeckHandle | null>(null);

  useEffect(() => {
    const handle = deckRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let timerId: number | null = null;
    let step = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        if (step % 2 === 0) {
          deckRef.current?.setExpanded(true);
          step += 1;
          schedule(1900);
        } else {
          deckRef.current?.cyclePromoteNext();
          step += 1;
          schedule(1500);
        }
      }, delayMs);
    };

    schedule(600);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onClick={() => {
        if (interactive) {
          stopAutoDemo();
          deckRef.current?.setExpanded(false);
        }
      }}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <StackedCardDeck ref={deckRef} disabled={!interactive} />
    </div>
  );
}
