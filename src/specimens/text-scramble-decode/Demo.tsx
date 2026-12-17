"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { TextScrambleDecode, type TextScrambleDecodeHandle } from "./TextScrambleDecode";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const ref = useRef<TextScrambleDecodeHandle | null>(null);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) ref.current?.reset();
      return;
    }

    let timerId: number | null = null;
    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        ref.current?.decodeNext();
        schedule(2200);
      }, delayMs);
    };

    schedule(650);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerOverCapture={(e) => {
        if (interactive && e.pointerType !== "touch") stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <TextScrambleDecode
        ref={ref}
        disabled={!interactive}
        fontFamily="var(--font-mono)"
        style={{ fontSize: "clamp(28px, 9.2cqi, 40px)" }}
      />
    </div>
  );
}
