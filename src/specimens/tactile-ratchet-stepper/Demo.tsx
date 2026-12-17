"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  TactileRatchetStepper,
  type TactileRatchetStepperHandle,
} from "./TactileRatchetStepper";

const MIN_VAL = 0;
const MAX_VAL = 12;
const INITIAL_VAL = 5;

const THUMB_STIFFNESS = 300;
const DEMO_CYCLE_MS = 9000;
const DEMO_MAX_PULL = 18;
const DEMO_FREQ = 1.2 + (THUMB_STIFFNESS - 140) / 340;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const stepperRef = useRef<TactileRatchetStepperHandle | null>(null);

  // Autonomous showcase loop: seamless 5 -> 12 (max recoil) -> 0 (min recoil) -> 5 cycle with background pause
  useEffect(() => {
    const handle = stepperRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.resetDemo(INITIAL_VAL);
      return;
    }

    let rafId = 0;
    let lastTs = 0;
    let elapsed = 0;

    const tickDemo = (now: number) => {
      rafId = 0;
      if (document.hidden) {
        lastTs = 0;
        return;
      }

      const dt = lastTs ? Math.min(64, Math.max(0, now - lastTs)) : 0;
      lastTs = now;
      elapsed += dt;
      const t = (elapsed % DEMO_CYCLE_MS) / DEMO_CYCLE_MS;

      let pull = 0;
      let shellOffset = 0;
      let val = INITIAL_VAL;
      let dir: 1 | -1 = 1;
      let dragDir: -1 | 0 | 1 = 0;
      let blockedSide: -1 | 0 | 1 = 0;

      if (t < 0.06) {
        val = INITIAL_VAL;
      } else if (t < 0.34) {
        const u = (t - 0.06) / 0.28;
        pull = Math.sin(Math.min(1, u * 1.65) * (Math.PI / 2)) * DEMO_MAX_PULL;
        shellOffset = pull * 0.16;
        val = Math.min(MAX_VAL, INITIAL_VAL + Math.floor(u * (MAX_VAL - INITIAL_VAL + 0.45)));
        dragDir = 1;
      } else if (t < 0.48) {
        const u = (t - 0.34) / 0.14;
        const s = u * 0.65;
        const shake = s < 0.34 ? Math.sin(s * 48) * Math.exp(-s * 12) * 4 : 0;
        pull = Math.cos(u * Math.PI * DEMO_FREQ) * Math.exp(-u * 5.2) * DEMO_MAX_PULL;
        shellOffset = pull * 0.16 + shake;
        val = MAX_VAL;
        blockedSide = s < 0.32 ? 1 : 0;
      } else if (t < 0.72) {
        const u = (t - 0.48) / 0.24;
        pull = -Math.sin(Math.min(1, u * 1.6) * (Math.PI / 2)) * DEMO_MAX_PULL * 0.92;
        shellOffset = pull * 0.16;
        val = Math.max(MIN_VAL, MAX_VAL - Math.floor(u * (MAX_VAL - MIN_VAL + 0.45)));
        dir = -1;
        dragDir = -1;
      } else if (t < 0.85) {
        const u = (t - 0.72) / 0.13;
        const s = u * 0.65;
        const shake = s < 0.34 ? -Math.sin(s * 48) * Math.exp(-s * 12) * 4 : 0;
        pull = -Math.cos(u * Math.PI * DEMO_FREQ) * Math.exp(-u * 5.2) * (DEMO_MAX_PULL * 0.92);
        shellOffset = pull * 0.16 + shake;
        val = MIN_VAL;
        dir = -1;
        blockedSide = s < 0.32 ? -1 : 0;
      } else if (t < 0.94) {
        const u = (t - 0.85) / 0.09;
        pull = Math.sin(Math.min(1, u * 1.7) * (Math.PI / 2)) * DEMO_MAX_PULL * 0.72;
        shellOffset = pull * 0.16;
        val = Math.min(INITIAL_VAL, MIN_VAL + Math.floor(u * (INITIAL_VAL - MIN_VAL + 0.45)));
        dragDir = 1;
      } else {
        const u = (t - 0.94) / 0.06;
        pull = Math.cos(u * Math.PI * DEMO_FREQ) * Math.exp(-u * 5.4) * (DEMO_MAX_PULL * 0.72);
        shellOffset = pull * 0.16;
        val = INITIAL_VAL;
      }

      stepperRef.current?.applyDemoFrame({
        value: val,
        dir,
        pull,
        shellOffset,
        dragDir,
        blockedSide,
      });
      rafId = requestAnimationFrame(tickDemo);
    };

    const scheduleDemo = () => {
      if (!document.hidden && !rafId) {
        lastTs = 0;
        rafId = requestAnimationFrame(tickDemo);
      }
    };

    const onVisChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        lastTs = 0;
      } else {
        scheduleDemo();
      }
    };

    document.addEventListener("visibilitychange", onVisChange);
    scheduleDemo();
    return () => {
      document.removeEventListener("visibilitychange", onVisChange);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden select-none">
      <TactileRatchetStepper
        ref={stepperRef}
        defaultValue={INITIAL_VAL}
        min={MIN_VAL}
        max={MAX_VAL}
        stiffness={THUMB_STIFFNESS}
        compact
        disabled={!interactive}
        onInteract={stopAutoDemo}
      />
    </div>
  );
}
