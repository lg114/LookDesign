"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { PasswordRollInput, type PasswordRevealMode } from "./PasswordRollInput";

const DEFAULT_PASSWORD = "k9#nova42";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [value, setValue] = useState(DEFAULT_PASSWORD);
  const [mode, setMode] = useState<PasswordRevealMode>("hidden");
  const prevInteractiveRef = useRef(interactive);

  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      setValue(DEFAULT_PASSWORD);
      setMode("hidden");
    }
  }, [interactive]);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setMode("hidden");
      return;
    }

    let active = true;
    let timerId: number | null = null;
    const steps: Array<{ wait: number; mode: PasswordRevealMode }> = [
      { wait: 950, mode: "peeking" },
      { wait: 1150, mode: "hidden" },
      { wait: 1000, mode: "visible" },
      { wait: 2000, mode: "hidden" },
    ];

    let idx = 0;
    const schedule = () => {
      const step = steps[idx];
      timerId = window.setTimeout(() => {
        timerId = null;
        if (!active) return;
        if (document.hidden) {
          schedule();
          return;
        }
        setMode(step.mode);
        idx = (idx + 1) % steps.length;
        schedule();
      }, step.wait);
    };

    schedule();
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <PasswordRollInput
        value={value}
        onChange={setValue}
        revealMode={mode}
        onRevealModeChange={setMode}
        disabled={!interactive}
      />
    </div>
  );
}
