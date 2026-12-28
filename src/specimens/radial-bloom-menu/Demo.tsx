"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { RadialBloomMenu, type RadialBloomMenuHandle } from "./RadialBloomMenu";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const menuRef = useRef<RadialBloomMenuHandle | null>(null);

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

      // 1) Bloom radial ring at center
      at(() => menuRef.current?.previewBloom({ open: true, activeIndex: null }), 380);
      // 2) Glide through Top (Pin) -> Right (Share) -> Left (Copy)
      at(() => menuRef.current?.previewBloom({ open: true, activeIndex: 0, vector: { dx: 0, dy: -46 } }), 920);
      at(() => menuRef.current?.previewBloom({ open: true, activeIndex: 1, vector: { dx: 46, dy: 0 } }), 1560);
      at(() => menuRef.current?.previewBloom({ open: true, activeIndex: 3, vector: { dx: -46, dy: 0 } }), 2240);
      // 3) Release to commit "Copied" confirmation pill
      at(() => menuRef.current?.previewCommit(3), 2960);
      at(runCycle, 5150);
    };

    at(runCycle, 450);
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerOverCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("[data-radial-trigger]")) stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
    >
      <RadialBloomMenu ref={menuRef} disabled={!interactive} />
    </div>
  );
}
