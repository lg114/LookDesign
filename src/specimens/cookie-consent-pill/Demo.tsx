"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { CookieConsentPill, type CookieConsentPillHandle } from "./CookieConsentPill";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const pillRef = useRef<CookieConsentPillHandle | null>(null);

  useEffect(() => {
    const handle = pillRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    let step = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        if (document.hidden) {
          schedule(900);
          return;
        }
        const p = pillRef.current;
        if (!p) return;

        const stage = step % 5;
        if (stage === 0) {
          p.setPhase("manage");
          step += 1;
          schedule(950);
        } else if (stage === 1) {
          p.setAnalytics(false);
          step += 1;
          schedule(1050);
        } else if (stage === 2) {
          p.setPhase("saved");
          step += 1;
          schedule(1750);
        } else if (stage === 3) {
          p.setPhase("banner");
          step += 1;
          schedule(450);
        } else {
          p.setAnalytics(true);
          p.setPreferences(true);
          step += 1;
          schedule(1150);
        }
      }, delayMs);
    };

    schedule(800);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative h-full w-full"
    >
      <CookieConsentPill ref={pillRef} disabled={!interactive} />
    </div>
  );
}
