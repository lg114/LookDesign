"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  GooMorphMenu,
  type GooMorphMenuHandle,
} from "./GooMorphMenu";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const menuRef = useRef<GooMorphMenuHandle | null>(null);

  useEffect(() => {
    const handle = menuRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let cancelled = false;
    const timers: number[] = [];
    const at = (fn: () => void, ms: number) => {
      timers.push(
        window.setTimeout(() => {
          if (!cancelled) fn();
        }, ms)
      );
    };

    const runCycle = () => {
      if (cancelled) return;
      if (document.hidden) {
        at(runCycle, 900);
        return;
      }
      // 1) Stretch open with viscous resistance -> 4 droplets stream out
      at(() => menuRef.current?.setOpen(true), 320);
      // 2) Liquid selection flows across multiple items (0 -> 2 -> 3 -> 1)
      at(() => menuRef.current?.selectItem("frame"), 1480);
      at(() => menuRef.current?.selectItem("note"), 2340);
      at(() => menuRef.current?.selectItem("draw"), 3160);
      // 3) Reverse suction pulls items back into trigger with crisp rebound snap
      at(() => menuRef.current?.setOpen(false), 4120);
      at(() => menuRef.current?.selectItem("select"), 4600);
      at(runCycle, 5550);
    };

    runCycle();
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-goo-interactive]")) {
          stopAutoDemo();
        }
      }}
      onFocusCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-goo-interactive]")) {
          stopAutoDemo();
        }
      }}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <GooMorphMenu ref={menuRef} disabled={!interactive} />
    </div>
  );
}
