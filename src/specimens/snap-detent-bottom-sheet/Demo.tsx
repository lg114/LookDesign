"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { SnapDetentBottomSheet, type SheetDetent } from "./SnapDetentBottomSheet";

const SEQUENCE: readonly SheetDetent[] = [1, 2, 0];
const DELAYS: readonly number[] = [1150, 1450, 1150];

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [detent, setDetent] = useState<SheetDetent>(0);
  const stepRef = useRef(0);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setDetent(0);
      }
      return;
    }

    let active = true;
    let timerId: number | null = null;

    const runStep = (waitMs: number) => {
      timerId = window.setTimeout(() => {
        timerId = null;
        if (!active) return;
        if (document.hidden) {
          runStep(900);
          return;
        }
        const idx = stepRef.current % SEQUENCE.length;
        setDetent(SEQUENCE[idx]);
        stepRef.current += 1;
        runStep(DELAYS[idx]);
      }, waitMs);
    };

    runStep(760);

    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <SnapDetentBottomSheet
        detent={detent}
        disabled={!interactive}
        onDetentChange={(next) => {
          stopAutoDemo();
          setDetent(next);
        }}
      />
    </div>
  );
}
