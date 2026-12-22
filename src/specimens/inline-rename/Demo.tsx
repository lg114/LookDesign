"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { InlineRename, type InlineRenameHandle } from "./InlineRename";

const DEMO_NEXT = "Q4 Notes";
const DEMO_BACK = "Launch Notes";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const renameRef = useRef<InlineRenameHandle | null>(null);
  const cycleRef = useRef(0);

  useEffect(() => {
    const handle = renameRef.current;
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

      const target = cycleRef.current % 2 === 0 ? DEMO_NEXT : DEMO_BACK;
      cycleRef.current += 1;

      at(() => renameRef.current?.setPreviewHover(true), 200);
      at(() => renameRef.current?.startPreviewEdit(true), 880);
      let t = 1520;
      for (let i = 1; i <= target.length; i++) {
        const slice = target.slice(0, i);
        at(() => renameRef.current?.setPreviewDraft(slice, false), t);
        t += 78;
      }
      at(() => renameRef.current?.commitPreview(), t + 360);
      at(runCycle, t + 2350);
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
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-6 select-none"
    >
      <InlineRename ref={renameRef} defaultValue="Launch Notes" disabled={!interactive} />
    </div>
  );
}
