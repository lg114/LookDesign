"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { ExpandableSearch, type ExpandableSearchHandle } from "./ExpandableSearch";

const DEMO_QUERY = "spring";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const searchRef = useRef<ExpandableSearchHandle | null>(null);

  useEffect(() => {
    const handle = searchRef.current;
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

      at(() => searchRef.current?.previewOpen(), 200);
      let t = 860;
      for (let i = 1; i <= DEMO_QUERY.length; i++) {
        const slice = DEMO_QUERY.slice(0, i);
        at(() => searchRef.current?.setPreviewQuery(slice), t);
        t += 85;
      }
      at(() => searchRef.current?.clearQuery(), t + 1080);
      at(() => searchRef.current?.previewClose(), t + 1880);
      at(runCycle, t + 3350);
    };

    at(runCycle, 650);
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <ExpandableSearch ref={searchRef} disabled={!interactive} />
    </div>
  );
}
