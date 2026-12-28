"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { FanningFolderPeek, type FanningFolderPeekHandle } from "./FanningFolderPeek";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const folderRef = useRef<FanningFolderPeekHandle | null>(null);

  useEffect(() => {
    const handle = folderRef.current;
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

      // 1) Open folder & fan 3 cards
      at(() => folderRef.current?.setPreview({ open: true, hoverIndex: null, pulledIndex: null }), 320);
      // 2) Sweep pointer across Motion -> Type -> Grid
      at(() => folderRef.current?.setPreview({ open: true, hoverIndex: 0 }), 950);
      at(() => folderRef.current?.setPreview({ open: true, hoverIndex: 1 }), 1480);
      at(() => folderRef.current?.setPreview({ open: true, hoverIndex: 2 }), 2020);
      // 3) Pull out center "Type" card
      at(() => folderRef.current?.setPreview({ open: true, hoverIndex: 1, pulledIndex: 1 }), 2680);
      // 4) Tuck card back into fanned pocket, then close folder
      at(() => folderRef.current?.setPreview({ open: true, hoverIndex: 1, pulledIndex: null }), 4180);
      at(() => folderRef.current?.setPreview({ open: false, hoverIndex: null, pulledIndex: null }), 4920);
      at(runCycle, 6150);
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
        if ((e.target as HTMLElement | null)?.closest("[data-folder-interactive]")) stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
    >
      <FanningFolderPeek ref={folderRef} disabled={!interactive} />
    </div>
  );
}
