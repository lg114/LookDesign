"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  MagneticSplitPane,
  type MagneticSplitPaneHandle,
  type SplitPaneCollapsedSide,
} from "./MagneticSplitPane";

const SEQUENCE: ReadonlyArray<{ ratio: number; collapsed: SplitPaneCollapsedSide; waitMs: number }> = [
  { ratio: 0.9, collapsed: "right", waitMs: 1250 },
  { ratio: 0.5, collapsed: "none", waitMs: 950 },
  { ratio: 0.1, collapsed: "left", waitMs: 1250 },
  { ratio: 0.5, collapsed: "none", waitMs: 1050 },
];

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const splitRef = useRef<MagneticSplitPaneHandle | null>(null);
  const stepRef = useRef(0);

  useEffect(() => {
    const handle = splitRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) {
        handle?.reset();
      }
      return;
    }

    let active = true;
    let timerId: number | null = null;

    const runNext = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        timerId = null;
        if (!active) return;
        if (document.hidden) {
          runNext(900);
          return;
        }
        const entry = SEQUENCE[stepRef.current % SEQUENCE.length];
        stepRef.current += 1;
        splitRef.current?.setSplit(entry.ratio, entry.collapsed, true);
        runNext(entry.waitMs);
      }, delayMs);
    };

    runNext(800);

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
      <MagneticSplitPane
        ref={splitRef}
        disabled={!interactive}
        className="h-[clamp(168px,29cqi,198px)] w-full max-w-[580px]"
      />
    </div>
  );
}
