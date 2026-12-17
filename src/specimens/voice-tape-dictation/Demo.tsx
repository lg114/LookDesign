"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  VoiceTapeDictation,
  type VoiceTapeDictationHandle,
} from "./VoiceTapeDictation";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const voiceRef = useRef<VoiceTapeDictationHandle | null>(null);

  // Autonomous showcase: idle -> top live words + bottom rolling tape & morphed pill -> fold -> send -> loop
  useEffect(() => {
    const handle = voiceRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let active = true;
    let timerId: number | null = null;

    const schedule = (fn: () => void, ms: number) => {
      timerId = window.setTimeout(() => {
        timerId = null;
        if (!active) return;
        if (document.hidden) {
          schedule(fn, 900);
          return;
        }
        fn();
      }, ms);
    };

    const runCycle = () => {
      voiceRef.current?.startDemoRecording(() => {
        if (!active) return;
        schedule(() => {
          voiceRef.current?.triggerDemoSend(() => {
            if (!active) return;
            schedule(runCycle, 760);
          });
        }, 1500);
      });
    };

    schedule(runCycle, 680);

    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <VoiceTapeDictation
        ref={voiceRef}
        disabled={!interactive}
        onInteract={stopAutoDemo}
      />
    </div>
  );
}
