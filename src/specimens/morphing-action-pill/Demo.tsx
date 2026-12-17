"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { MorphingActionPill, type MorphingActionStatus } from "./MorphingActionPill";

const LOADING_MS = 1150;
const SUCCESS_HOLD_MS = 1550;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [status, setStatus] = useState<MorphingActionStatus>("idle");
  const actionTimersRef = useRef<number[]>([]);
  const demoTimerRef = useRef<number | null>(null);
  const prevInteractiveRef = useRef(interactive);

  const clearTimers = useCallback(() => {
    for (const id of actionTimersRef.current) window.clearTimeout(id);
    actionTimersRef.current = [];
    if (demoTimerRef.current !== null) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const runDeploySequence = useCallback(
    (onDone?: () => void) => {
      for (const id of actionTimersRef.current) window.clearTimeout(id);
      actionTimersRef.current = [];
      setStatus("loading");
      actionTimersRef.current.push(
        window.setTimeout(() => setStatus("success"), LOADING_MS),
        window.setTimeout(() => {
          setStatus("idle");
          onDone?.();
        }, LOADING_MS + SUCCESS_HOLD_MS)
      );
    },
    []
  );

  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      clearTimers();
      setStatus("idle");
    }
  }, [interactive, clearTimers]);

  useEffect(() => {
    if (!runAutoDemo) {
      clearTimers();
      if (!userTookControl) setStatus("idle");
      return;
    }

    let cancelled = false;
    const schedule = (delayMs: number) => {
      if (demoTimerRef.current !== null) window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = window.setTimeout(() => {
        demoTimerRef.current = null;
        if (cancelled) return;
        if (document.hidden) {
          schedule(900);
          return;
        }
        runDeploySequence(() => {
          if (!cancelled) schedule(1050);
        });
      }, delayMs);
    };

    schedule(600);
    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [runAutoDemo, userTookControl, clearTimers, runDeploySequence]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <MorphingActionPill
        status={status}
        disabled={!interactive}
        onAction={() => {
          stopAutoDemo();
          runDeploySequence();
        }}
      />
    </div>
  );
}
