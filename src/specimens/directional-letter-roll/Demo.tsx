"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  DirectionalLetterRoll,
  type DirectionalLetterRollHandle,
  type WaveDir,
} from "./DirectionalLetterRoll";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const ref = useRef<DirectionalLetterRollHandle | null>(null);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        ref.current?.reset();
      }
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    let step = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        if (document.hidden) {
          schedule(900);
          return;
        }
        const phase = step % 3;
        if (phase === 0) {
          ref.current?.wave(true, "ltr");
          step += 1;
          schedule(1250);
        } else if (phase === 1) {
          ref.current?.wave(false, "rtl");
          step += 1;
          schedule(900);
        } else {
          const dir: WaveDir = Math.floor(step / 3) % 2 === 0 ? "ltr" : "rtl";
          ref.current?.swapNext(dir, true);
          step += 1;
          schedule(2150);
        }
      }, delayMs);
    };

    schedule(580);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerOverCapture={(e) => {
        if (interactive && e.pointerType !== "touch") stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <DirectionalLetterRoll
        ref={ref}
        disabled={!interactive}
        style={{ fontSize: "clamp(30px, 9.6cqi, 42px)" }}
      />
    </div>
  );
}
