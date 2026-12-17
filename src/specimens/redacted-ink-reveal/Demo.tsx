"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { RedactedInkReveal, type RedactedInkRevealHandle } from "./RedactedInkReveal";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const ref = useRef<RedactedInkRevealHandle | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!runAutoDemo) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (!userTookControl) {
        ref.current?.setPreview([false, false]);
      }
      return;
    }

    let active = true;
    let step = 0;

    const schedule = (waitMs: number) => {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (!active) return;
        if (document.hidden) {
          schedule(900);
          return;
        }
        const beat = step % 4;
        step += 1;

        if (beat === 0) {
          ref.current?.setPreview([true, false], [true, true]);
          schedule(1050);
        } else if (beat === 1) {
          ref.current?.setPreview([true, true], [true, true]);
          schedule(1550);
        } else if (beat === 2) {
          ref.current?.setPreview([true, false], [true, false]);
          schedule(340);
        } else {
          ref.current?.setPreview([false, false], [false, false]);
          schedule(1150);
        }
      }, waitMs);
    };

    schedule(820);
    return () => {
      active = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerOverCapture={(e) => {
        if (interactive && e.pointerType === "mouse") stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-5 select-none"
    >
      <RedactedInkReveal ref={ref} disabled={!interactive} />
    </div>
  );
}
