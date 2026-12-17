"use client";

import React, { useEffect, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { DisclosureAccordion } from "./DisclosureAccordion";

const DEMO_IDS = ["lookdesign", "self-contained", "accessible"] as const;

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [openIds, setOpenIds] = useState<string[]>([DEMO_IDS[0]]);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setOpenIds([DEMO_IDS[0]]);
      return;
    }

    let timerId: number | null = null;
    let index = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        index = (index + 1) % DEMO_IDS.length;
        setOpenIds([DEMO_IDS[index]]);
        schedule(2000);
      }, delayMs);
    };

    schedule(900);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <DisclosureAccordion
        exclusive
        openIds={openIds}
        disabled={!interactive}
        onOpenChange={(next) => {
          stopAutoDemo();
          setOpenIds(next);
        }}
      />
    </div>
  );
}
