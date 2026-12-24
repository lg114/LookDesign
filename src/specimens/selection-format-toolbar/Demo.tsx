"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  SelectionFormatToolbar,
  type SelectionFormatToolbarHandle,
} from "./SelectionFormatToolbar";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const toolbarRef = useRef<SelectionFormatToolbarHandle | null>(null);

  useEffect(() => {
    const handle = toolbarRef.current;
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

      // Select "stay quiet" -> apply italic -> glide toolbar down to "immediate clarity." -> bold + highlight
      at(() => toolbarRef.current?.previewSelect({ start: 2, end: 3 }), 260);
      at(() => toolbarRef.current?.previewToggle("italic"), 1020);
      at(() => toolbarRef.current?.previewSelect({ start: 12, end: 13 }), 2050);
      at(() => toolbarRef.current?.previewToggle("bold"), 2820);
      at(() => toolbarRef.current?.previewToggle("highlight"), 3420);
      at(() => toolbarRef.current?.previewSelect(null), 4520);
      at(() => toolbarRef.current?.reset(), 5950);
      at(runCycle, 6750);
    };

    at(runCycle, 550);
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-6 select-none"
    >
      <SelectionFormatToolbar ref={toolbarRef} disabled={!interactive} />
    </div>
  );
}
