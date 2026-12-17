"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { StackedToastDeck, type StackedToastDeckHandle } from "./StackedToastDeck";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const deckRef = useRef<StackedToastDeckHandle | null>(null);

  useEffect(() => {
    const handle = deckRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let active = true;
    let timerId: number | null = null;

    const schedule = (fn: () => void, ms: number) => {
      timerId = window.setTimeout(() => {
        timerId = null;
        if (!active) return;
        if (document.hidden) {
          schedule(fn, 900);
          return;
        }
        fn();
      }, ms);
    };

    const runStep = (stage: number) => {
      if (!active) return;
      if (stage === 0) {
        deckRef.current?.expand();
        schedule(() => runStep(1), 1150);
      } else if (stage === 1) {
        deckRef.current?.dismissFront(false);
        schedule(() => runStep(2), 950);
      } else if (stage === 2) {
        deckRef.current?.push(false);
        schedule(() => runStep(3), 1050);
      } else {
        deckRef.current?.collapse();
        schedule(() => runStep(0), 1350);
      }
    };

    schedule(() => runStep(0), 820);

    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onFocusCapture={stopAutoDemo}
      onPointerOverCapture={(e) => {
        if (interactive && e.pointerType === "mouse") stopAutoDemo();
      }}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 select-none"
    >
      <StackedToastDeck ref={deckRef} disabled={!interactive} />
    </div>
  );
}
