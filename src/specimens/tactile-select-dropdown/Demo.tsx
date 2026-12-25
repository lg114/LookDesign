"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  TactileSelectDropdown,
  type TactileSelectDropdownHandle,
} from "./TactileSelectDropdown";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const selectRef = useRef<TactileSelectDropdownHandle | null>(null);

  useEffect(() => {
    const handle = selectRef.current;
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

      // Open -> glide to Thinking -> select (trigger springs wider) -> reopen -> select Fast (springs narrower) -> reset
      at(() => selectRef.current?.previewOpen(true), 300);
      at(() => selectRef.current?.previewHighlight(1), 860);
      at(() => selectRef.current?.previewHighlight(2), 1280);
      at(() => selectRef.current?.previewSelect("thinking"), 1920);
      at(() => selectRef.current?.previewOpen(true), 3080);
      at(() => selectRef.current?.previewHighlight(1), 3680);
      at(() => selectRef.current?.previewSelect("fast"), 4320);
      at(() => selectRef.current?.reset(), 5550);
      at(runCycle, 6650);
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
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <TactileSelectDropdown ref={selectRef} disabled={!interactive} />
    </div>
  );
}
