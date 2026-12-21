"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { SkeletonReveal, type SkeletonRevealHandle } from "./SkeletonReveal";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const cardRef = useRef<SkeletonRevealHandle | null>(null);

  useEffect(() => {
    const handle = cardRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.setLoading(false);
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
      cardRef.current?.replay();
      timerId = window.setTimeout(cycle, 3200);
    };

    timerId = window.setTimeout(cycle, 650);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <SkeletonReveal ref={cardRef} disabled={!interactive} />
    </div>
  );
}
