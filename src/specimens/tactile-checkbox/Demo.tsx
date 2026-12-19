"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { TactileCheckbox, type TactileCheckboxHandle } from "./TactileCheckbox";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [checked, setChecked] = useState(false);

  const checkRef = useRef<TactileCheckboxHandle | null>(null);
  const checkedRef = useRef(false);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        checkedRef.current = false;
        setChecked(false);
      }
      return;
    }

    let cancelled = false;
    let timers: number[] = [];
    const clearTimers = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const runStep = () => {
      clearTimers();
      if (cancelled) return;
      if (document.hidden) {
        timers.push(window.setTimeout(runStep, 900));
        return;
      }

      checkRef.current?.pressPulse();
      timers.push(
        window.setTimeout(() => {
          if (cancelled) return;
          const next = !checkedRef.current;
          checkedRef.current = next;
          setChecked(next);
        }, 160)
      );

      timers.push(
        window.setTimeout(() => {
          if (!cancelled) runStep();
        }, 1550)
      );
    };

    timers.push(window.setTimeout(runStep, 600));
    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
    >
      <TactileCheckbox
        ref={checkRef}
        checked={checked}
        disabled={!interactive}
        onCheckedChange={(next) => {
          stopAutoDemo();
          checkedRef.current = next;
          setChecked(next);
        }}
      />
    </div>
  );
}
