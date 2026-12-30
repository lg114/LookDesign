"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  StagedStatusPill,
  type StagedStatusPillHandle,
} from "./StagedStatusPill";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const pillRef = useRef<StagedStatusPillHandle | null>(null);

  useEffect(() => {
    const handle = pillRef.current;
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
      // 1) Full success pass: Connecting -> Analyzing -> Generating -> emerald Ready
      at(() => pillRef.current?.startRun(), 260);
      // 2) Brief error-shake & retry showcase: Connecting -> Analyzing -> Failed (shake) -> retry to Ready
      at(() => pillRef.current?.startRun({ failAtStage: 2 }), 5150);
      at(runCycle, 8850);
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
        if ((e.target as HTMLElement | null)?.closest("[data-status-interactive]")) {
          stopAutoDemo();
        }
      }}
      onFocusCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-status-interactive]")) {
          stopAutoDemo();
        }
      }}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <StagedStatusPill ref={pillRef} autoRun={false} disabled={!interactive} />
    </div>
  );
}
