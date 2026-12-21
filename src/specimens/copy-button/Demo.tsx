"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { CopyButton, type CopyButtonHandle } from "./CopyButton";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const btnRef = useRef<CopyButtonHandle | null>(null);

  useEffect(() => {
    const handle = btnRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;

    const cycle = () => {
      if (cancelled) return;
      if (document.hidden) {
        timerId = window.setTimeout(cycle, 900);
        return;
      }
      btnRef.current?.trigger();
      timerId = window.setTimeout(cycle, 2850);
    };

    timerId = window.setTimeout(cycle, 720);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
    >
      <CopyButton ref={btnRef} text="LookDesign Copy Button" disabled={!interactive} />
    </div>
  );
}
