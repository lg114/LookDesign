"use client";

import React, { useEffect, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { ViewModeMorph, type ViewMorphMode } from "./ViewModeMorph";

const SEQUENCE: ReadonlyArray<{ mode: ViewMorphMode; focus: number }> = [
  { mode: "grid", focus: 0 },
  { mode: "focus", focus: 0 },
  { mode: "focus", focus: 2 },
  { mode: "grid", focus: 2 },
  { mode: "list", focus: 0 },
];

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [state, setState] = useState<{ mode: ViewMorphMode; focus: number }>({
    mode: "list",
    focus: 0,
  });

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setState({ mode: "list", focus: 0 });
      return;
    }

    let step = -1;
    let intervalId: number | null = null;

    const advance = () => {
      if (document.hidden) return;
      step = (step + 1) % SEQUENCE.length;
      setState(SEQUENCE[step]);
    };

    const startTimer = window.setTimeout(() => {
      advance();
      intervalId = window.setInterval(advance, 1650);
    }, 550);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative h-full w-full">
      <ViewModeMorph
        mode={state.mode}
        focusedIndex={state.focus}
        disabled={!interactive}
        onModeChange={(nextMode) => {
          stopAutoDemo();
          setState((prev) => ({ ...prev, mode: nextMode }));
        }}
        onFocusChange={(nextFocus) => {
          stopAutoDemo();
          setState((prev) => ({ ...prev, focus: nextFocus }));
        }}
      />
    </div>
  );
}
