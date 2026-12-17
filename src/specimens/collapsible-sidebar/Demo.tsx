"use client";

import React, { useEffect, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { CollapsibleSidebar } from "./CollapsibleSidebar";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [expanded, setExpanded] = useState(true);
  const [activeId, setActiveId] = useState("inbox");

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setExpanded(true);
        setActiveId("inbox");
      }
      return;
    }

    let timerId: number | null = null;
    let step = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        const phase = step % 4;
        if (phase === 0) {
          setExpanded(false);
          step += 1;
          schedule(1400);
        } else if (phase === 1) {
          setActiveId("liked");
          step += 1;
          schedule(1000);
        } else if (phase === 2) {
          setExpanded(true);
          step += 1;
          schedule(1450);
        } else {
          setActiveId("inbox");
          step += 1;
          schedule(1350);
        }
      }, delayMs);
    };

    schedule(900);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <CollapsibleSidebar
        expanded={expanded}
        activeId={activeId}
        disabled={!interactive}
        onExpandedChange={(next) => {
          stopAutoDemo();
          setExpanded(next);
        }}
        onActiveChange={(next) => {
          stopAutoDemo();
          setActiveId(next);
        }}
      />
    </div>
  );
}
