"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { NumberFlowOdometer } from "./NumberFlowOdometer";

const TIER_COUNT = 3;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [tierIdx, setTierIdx] = useState(0);
  const tierIdxRef = useRef(0);
  const prevInteractiveRef = useRef(interactive);

  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      tierIdxRef.current = 0;
      setTierIdx(0);
    }
  }, [interactive]);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        tierIdxRef.current = 0;
        setTierIdx(0);
      }
      return;
    }

    let active = true;
    let timerId: number | null = null;
    const schedule = (ms: number) => {
      timerId = window.setTimeout(() => {
        timerId = null;
        if (!active) return;
        if (document.hidden) {
          schedule(900);
          return;
        }
        const next = (tierIdxRef.current + 1) % TIER_COUNT;
        tierIdxRef.current = next;
        setTierIdx(next);
        schedule(1750);
      }, ms);
    };

    schedule(950);
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 select-none">
      <NumberFlowOdometer
        activeTierIndex={tierIdx}
        disabled={!interactive}
        onTierChange={(idx) => {
          stopAutoDemo();
          tierIdxRef.current = idx;
          setTierIdx(idx);
        }}
      />
    </div>
  );
}
