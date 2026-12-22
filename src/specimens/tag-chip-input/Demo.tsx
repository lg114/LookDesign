"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { TagChipInput, type TagChipInputHandle } from "./TagChipInput";

const DEMO_WORD = "Layout";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const tagRef = useRef<TagChipInputHandle | null>(null);

  useEffect(() => {
    const handle = tagRef.current;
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

      // Type "Layout" naturally, commit, then demonstrate two-step Backspace guard
      let t = 260;
      for (let i = 1; i <= DEMO_WORD.length; i++) {
        const slice = DEMO_WORD.slice(0, i);
        at(() => tagRef.current?.setDraft(slice), t);
        t += 95;
      }
      at(() => tagRef.current?.addTag(DEMO_WORD), t + 260);
      at(() => tagRef.current?.armLast(), t + 1480);
      at(() => tagRef.current?.removeLast(), t + 2420);
      at(runCycle, t + 3750);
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
      <TagChipInput ref={tagRef} defaultValue={["Design", "Motion"]} disabled={!interactive} />
    </div>
  );
}
