"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { OTPInput, type OTPInputHandle } from "./OTPInput";

const CODE_LENGTH = 4;
const VALID_CODE = "2048";
const DEMO_ERROR_CODE = "1284";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );
  const otpRef = useRef<OTPInputHandle | null>(null);
  const timersRef = useRef<number[]>([]);
  const previewCycleRef = useRef(0);
  const reducedRef = useRef(reducedMotion);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  // Autonomous gallery choreography: briskly alternate Error shake -> Success wave directly
  useEffect(() => {
    const handle = otpRef.current;
    if (!runAutoDemo) {
      clearTimers();
      if (!userTookControl) handle?.reset();
      return;
    }

    let cancelled = false;

    const playPreviewClip = (code: string, onComplete: () => void) => {
      otpRef.current?.setPreviewCode("");

      if (reducedRef.current) {
        otpRef.current?.setPreviewCode(code);
        otpRef.current?.triggerPreviewOutcome(code);
        timersRef.current.push(
          window.setTimeout(onComplete, code === VALID_CODE ? 1500 : 820)
        );
        return;
      }

      const stepMs = 70;
      for (let i = 0; i < CODE_LENGTH; i++) {
        timersRef.current.push(
          window.setTimeout(() => {
            if (cancelled) return;
            const slice = code.slice(0, i + 1);
            otpRef.current?.setPreviewCode(slice);
            if (i === CODE_LENGTH - 1) {
              otpRef.current?.triggerPreviewOutcome(slice);
              timersRef.current.push(
                window.setTimeout(onComplete, code === VALID_CODE ? 1520 : 840)
              );
            }
          }, i * stepMs)
        );
      }
    };

    const launch = (delayMs: number) => {
      timersRef.current.push(
        window.setTimeout(() => {
          if (cancelled) return;
          if (document.hidden) {
            launch(800);
            return;
          }
          const code = previewCycleRef.current % 2 === 0 ? DEMO_ERROR_CODE : VALID_CODE;
          previewCycleRef.current += 1;
          playPreviewClip(code, () => {
            if (!cancelled) launch(260);
          });
        }, delayMs)
      );
    };

    launch(120);
    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [runAutoDemo, userTookControl, clearTimers]);

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center gap-[12px] overflow-hidden px-4 select-none">
      {/* Keep top 18px spacer balanced with bottom status slot so row sits optically dead-center */}
      <div className="h-[18px]" aria-hidden="true" />
      <OTPInput
        ref={otpRef}
        length={CODE_LENGTH}
        expectedCode={VALID_CODE}
        hint={`Try ${VALID_CODE}`}
        disabled={!interactive}
        onInteract={() => {
          clearTimers();
          stopAutoDemo();
        }}
      />
    </div>
  );
}
