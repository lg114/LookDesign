"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  AvatarStackSpread,
  DEFAULT_COLLABORATORS,
  type AvatarStackSpreadHandle,
  type Collaborator,
} from "./AvatarStackSpread";

const DEMO_COLLABORATORS: Collaborator[] = DEFAULT_COLLABORATORS.map((c) => ({
  ...c,
  avatarUrl: `/avatars/${c.id}.jpg`,
}));

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const stackRef = useRef<AvatarStackSpreadHandle | null>(null);

  useEffect(() => {
    const handle = stackRef.current;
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

      at(() => stackRef.current?.previewIndex(0), 240);
      at(() => stackRef.current?.previewIndex(2), 1180);
      at(() => stackRef.current?.previewFollow(2), 1920);
      at(() => stackRef.current?.previewIndex(4), 3050);
      at(() => stackRef.current?.previewIndex(5), 3920);
      at(() => stackRef.current?.reset(), 4920);
      at(runCycle, 6350);
    };

    at(runCycle, 550);
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerOverCapture={(e) => {
        if ((e.target as HTMLElement | null)?.closest("button")) stopAutoDemo();
      }}
      onPointerDownCapture={stopAutoDemo}
      onFocusCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <AvatarStackSpread
        ref={stackRef}
        collaborators={DEMO_COLLABORATORS}
        disabled={!interactive}
      />
    </div>
  );
}
