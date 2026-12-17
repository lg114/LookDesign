"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { SpringTabPill, type SpringTabItem } from "./SpringTabPill";

type TabId = "all" | "design" | "motion" | "code";

const TABS: readonly SpringTabItem<TabId>[] = [
  { id: "all", label: "All" },
  { id: "design", label: "Design" },
  { id: "motion", label: "Motion" },
  { id: "code", label: "Code" },
];

// Choreography showcasing both adjacent hops and cross-tab leaps
const DEMO_SEQUENCE: readonly TabId[] = ["all", "motion", "code", "design", "code", "all"];

const BASE_TAB_PX = 15;
const MIN_TAB_PX = 10;
const NARROW_STAGE_THRESHOLD = 304;
const STAGE_MIN_INSET = 16;

function computeTabPx(stageWidth: number): number {
  if (stageWidth <= 0 || stageWidth >= NARROW_STAGE_THRESHOLD) return BASE_TAB_PX;
  return Math.max(MIN_TAB_PX, Math.min(BASE_TAB_PX, Math.floor((stageWidth - 184) / 8)));
}

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [value, setValue] = useState<TabId>("all");
  const [tabPx, setTabPx] = useState(BASE_TAB_PX);
  const [pillScale, setPillScale] = useState(1);

  const stageElRef = useRef<HTMLDivElement | null>(null);
  const wrapElRef = useRef<HTMLDivElement | null>(null);

  const updateContainerFit = useCallback(() => {
    const stage = stageElRef.current;
    if (!stage) return;
    const stageW = stage.clientWidth;
    if (stageW <= 0) return;

    const nextTabPx = computeTabPx(stageW);
    setTabPx((prev) => (prev === nextTabPx ? prev : nextTabPx));

    const wrap = wrapElRef.current;
    if (!wrap) return;
    const shellW = wrap.offsetWidth;
    if (shellW <= 0) return;

    const availW = Math.max(120, stageW - STAGE_MIN_INSET);
    const nextScale =
      availW >= shellW ? 1 : Math.round(Math.max(0.6, Math.min(1, availW / shellW)) * 1000) / 1000;
    setPillScale((prev) => (Math.abs(prev - nextScale) < 0.002 ? prev : nextScale));
  }, []);

  useLayoutEffect(() => {
    updateContainerFit();
    const stage = stageElRef.current;
    const wrap = wrapElRef.current;
    if (!stage) return;

    const ro = new ResizeObserver(updateContainerFit);
    ro.observe(stage);
    if (wrap) ro.observe(wrap);

    let cancelled = false;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) updateContainerFit();
      });
    }
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [updateContainerFit]);

  useLayoutEffect(() => {
    updateContainerFit();
  }, [tabPx, updateContainerFit]);

  // Autonomous gallery showcase when idle
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setValue("all");
      return;
    }

    let step = 0;
    let intervalId: number | null = null;
    const startTimer = window.setTimeout(() => {
      if (!document.hidden) {
        step = (step + 1) % DEMO_SEQUENCE.length;
        setValue(DEMO_SEQUENCE[step]);
      }
      intervalId = window.setInterval(() => {
        if (document.hidden) return;
        step = (step + 1) % DEMO_SEQUENCE.length;
        setValue(DEMO_SEQUENCE[step]);
      }, 1650);
    }, 450);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      ref={stageElRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-2 select-none"
    >
      <div
        ref={wrapElRef}
        className="inline-flex shrink-0 items-center justify-center"
        style={pillScale < 1 ? { transform: `scale(${pillScale})` } : undefined}
      >
        <SpringTabPill
          items={TABS}
          value={value}
          onChange={setValue}
          onInteract={stopAutoDemo}
          ariaLabel="Spring tab pill"
          tabPaddingPx={tabPx}
          disabled={!interactive}
        />
      </div>
    </div>
  );
}
