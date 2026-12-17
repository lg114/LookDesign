"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { FluidTextUnfold } from "./FluidTextUnfold";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [expanded, setExpanded] = useState(false);
  const prevInteractiveRef = useRef(interactive);

  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      setExpanded(false);
    }
  }, [interactive]);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setExpanded(false);
      return;
    }

    let active = true;
    let timerId: number | null = null;
    const schedule = (nextOpen: boolean, waitMs: number) => {
      timerId = window.setTimeout(() => {
        timerId = null;
        if (!active) return;
        if (document.hidden) {
          schedule(nextOpen, 900);
          return;
        }
        setExpanded(nextOpen);
        schedule(!nextOpen, nextOpen ? 2100 : 1250);
      }, waitMs);
    };

    schedule(true, 920);
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <FluidTextUnfold
        expanded={expanded}
        disabled={!interactive}
        onToggle={(next) => {
          stopAutoDemo();
          setExpanded(next);
        }}
      />
    </div>
  );
}
