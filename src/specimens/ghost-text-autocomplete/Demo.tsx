"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { GhostTextAutocomplete, type GhostTextAutocompleteHandle } from "./GhostTextAutocomplete";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const editorRef = useRef<GhostTextAutocompleteHandle | null>(null);

  useEffect(() => {
    const handle = editorRef.current;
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

      // 1) Accept first word with Right-Arrow caret surf
      at(() => editorRef.current?.acceptWord(), 780);
      // 2) Accept rest of stage 1 with Tab keycap flash & ink wave
      at(() => editorRef.current?.acceptAll(), 1750);
      // 3) Accept stage 2 full clause across line wrap
      at(() => editorRef.current?.acceptAll(), 3150);
      // 4) Accept final stage 3 to complete sentence
      at(() => editorRef.current?.acceptAll(), 4650);
      // 5) Hold finished editorial sentence, then reset cleanly
      at(() => editorRef.current?.reset(), 6500);
      at(runCycle, 7400);
    };

    at(runCycle, 420);
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerOverCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-ghost-interactive]")) stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-5 select-none"
    >
      <GhostTextAutocomplete ref={editorRef} disabled={!interactive} />
    </div>
  );
}
