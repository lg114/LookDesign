"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { PromptBox, type PromptBoxHandle } from "./PromptBox";

const DEMO_PROMPT = "Tune dark spring damping";
const DEMO_CYCLE_MS = 190 + 2350 + 1050;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const promptRef = useRef<PromptBoxHandle | null>(null);

  // Autonomous showcase: steady sculpted fill -> launch swoosh -> equalizer & sheen -> settle
  useEffect(() => {
    const handle = promptRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let timerId: number | null = null;
    let active = true;

    const runStep = (stage: number, delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (!active) return;
        if (document.hidden) {
          runStep(stage, 900);
          return;
        }
        if (stage === 0) {
          promptRef.current?.setText(DEMO_PROMPT);
          runStep(1, 1450);
        } else {
          promptRef.current?.launchDemo(DEMO_PROMPT);
          runStep(0, DEMO_CYCLE_MS);
        }
      }, delayMs);
    };

    runStep(0, 650);
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <PromptBox
        ref={promptRef}
        disabled={!interactive}
        onInteract={stopAutoDemo}
        className="w-full max-w-[480px]"
      />
    </div>
  );
}
