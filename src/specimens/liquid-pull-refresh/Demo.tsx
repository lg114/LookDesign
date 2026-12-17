"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { LiquidPullRefresh, type LiquidPullRefreshHandle } from "./LiquidPullRefresh";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const pullRef = useRef<LiquidPullRefreshHandle | null>(null);

  useEffect(() => {
    const handle = pullRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let timerId: number | null = null;
    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (!document.hidden) pullRef.current?.refresh(false);
        schedule(3900);
      }, delayMs);
    };

    schedule(700);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <LiquidPullRefresh
        ref={pullRef}
        disabled={!interactive}
        className="h-[clamp(192px,58cqi,236px)] w-[clamp(216px,64cqi,256px)]"
      />
    </div>
  );
}
