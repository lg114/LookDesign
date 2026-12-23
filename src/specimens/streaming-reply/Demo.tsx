"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { StreamingText } from "./StreamingText";

const PASSAGES: readonly string[] = [
  "Good motion carries real weight. Each word settles with quiet clarity, guiding the eye without rushing it.",
  "Let tonal steps replace borders. Soft layers build hierarchy while bright ink marks what matters.",
] as const;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [passageIndex, setPassageIndex] = useState(0);
  const [simulate, setSimulate] = useState(false);
  const [cycleKey, setCycleKey] = useState(0);

  const timerRef = useRef<number | null>(null);
  const nextAutoIdxRef = useRef(0);
  const activeModeRef = useRef<"idle" | "auto" | "manual">("idle");

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  useEffect(() => {
    if (!runAutoDemo) {
      clearTimer();
      if (!userTookControl) {
        activeModeRef.current = "idle";
        setPassageIndex(0);
        setSimulate(false);
      }
      return;
    }

    let cancelled = false;
    activeModeRef.current = "auto";

    const launch = (delayMs: number) => {
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (cancelled) return;
        if (document.hidden) {
          launch(900);
          return;
        }
        const current = nextAutoIdxRef.current % PASSAGES.length;
        nextAutoIdxRef.current += 1;
        setPassageIndex(current);
        setSimulate(true);
        setCycleKey((k) => k + 1);
      }, delayMs);
    };

    launch(480);
    return () => {
      cancelled = true;
      clearTimer();
    };
  }, [runAutoDemo, userTookControl, clearTimer]);

  const passage = PASSAGES[passageIndex];

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-5 select-none">
      <button
        type="button"
        disabled={!interactive}
        aria-label={`${passage} — click to replay streaming text`}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          stopAutoDemo();
          clearTimer();
          activeModeRef.current = "manual";
          setPassageIndex((idx) => (idx + 1) % PASSAGES.length);
          setSimulate(true);
          setCycleKey((k) => k + 1);
        }}
        className={`w-[252px] max-w-full rounded-[12px] px-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
      >
        <StreamingText
          key={cycleKey}
          text={passage}
          simulate={simulate}
          onSimulateComplete={() => {
            if (activeModeRef.current === "auto") {
              clearTimer();
              timerRef.current = window.setTimeout(() => {
                timerRef.current = null;
                if (activeModeRef.current !== "auto") return;
                const current = nextAutoIdxRef.current % PASSAGES.length;
                nextAutoIdxRef.current += 1;
                setPassageIndex(current);
                setSimulate(true);
                setCycleKey((k) => k + 1);
              }, 2200);
            }
          }}
          className="min-h-[76px] text-[15px] leading-[1.6] font-normal tracking-[-0.015em] text-[#141414] dark:text-[#EFEFEF]"
        />
      </button>
    </div>
  );
}
