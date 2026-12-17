"use client";

import React, { useEffect, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { AccordionSplitDeck } from "./AccordionSplitDeck";

const PANEL_IDS = ["design", "motion", "layout"] as const;
type PanelId = (typeof PANEL_IDS)[number];

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [activeId, setActiveId] = useState<PanelId>("design");

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setActiveId("design");
      return;
    }

    let index = 0;
    let intervalId: number | null = null;
    const startTimer = window.setTimeout(() => {
      if (!document.hidden) {
        index = 1;
        setActiveId(PANEL_IDS[index]);
      }
      intervalId = window.setInterval(() => {
        if (!document.hidden) {
          index = (index + 1) % PANEL_IDS.length;
          setActiveId(PANEL_IDS[index]);
        }
      }, 1850);
    }, 650);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <AccordionSplitDeck
        value={activeId}
        disabled={!interactive}
        onChange={(nextId) => {
          stopAutoDemo();
          setActiveId(nextId as PanelId);
        }}
      />
    </div>
  );
}
