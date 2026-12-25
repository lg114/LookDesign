"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  ExpandableBreadcrumbPath,
  type ExpandableBreadcrumbPathHandle,
} from "./ExpandableBreadcrumbPath";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const pathRef = useRef<ExpandableBreadcrumbPathHandle | null>(null);

  useEffect(() => {
    const handle = pathRef.current;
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

      // Hover ellipsis -> unfold full path -> sweep shared pill -> trim to Design -> restore compact trail
      at(() => pathRef.current?.previewHover("ellipsis"), 260);
      at(() => {
        pathRef.current?.previewExpanded(true);
        pathRef.current?.previewHover("design");
      }, 920);
      at(() => pathRef.current?.previewHover("motion"), 1820);
      at(() => pathRef.current?.previewHover("specs"), 2480);
      at(() => {
        pathRef.current?.previewHover("design");
        pathRef.current?.previewDepth(1);
      }, 3320);
      at(() => pathRef.current?.previewHover(null), 4150);
      at(() => pathRef.current?.reset(), 4950);
      at(runCycle, 6250);
    };

    at(runCycle, 550);
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerOverCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("nav")) stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <ExpandableBreadcrumbPath ref={pathRef} disabled={!interactive} />
    </div>
  );
}
