"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  AdaptiveMediaGrid,
  type AdaptiveMediaGridHandle,
  type AdaptiveMediaTile,
} from "./AdaptiveMediaGrid";

type ArtworkShape = "horizon" | "planes" | "arch" | "rings";

function TileArtwork({ shape, accent }: { shape: ArtworkShape; accent: string }) {
  if (shape === "horizon") {
    return (
      <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-90">
        <circle cx="112" cy="36" r="14" style={{ fill: accent }} fillOpacity="0.16" />
        <path d="M -10 86 Q 54 52 170 78 L 170 120 L -10 120 Z" className="fill-black/[0.06] dark:fill-white/[0.06]" />
        <path d="M -10 98 Q 92 68 170 92 L 170 120 L -10 120 Z" className="fill-black/[0.045] dark:fill-white/[0.045]" />
      </svg>
    );
  }
  if (shape === "planes") {
    return (
      <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-90">
        <path d="M 88 -10 L 170 -10 L 170 120 L 42 120 Z" style={{ fill: accent }} fillOpacity="0.08" />
        <path d="M 118 -10 L 170 -10 L 170 120 L 82 120 Z" style={{ fill: accent }} fillOpacity="0.07" />
        <circle cx="44" cy="34" r="6" style={{ fill: accent }} fillOpacity="0.35" />
      </svg>
    );
  }
  if (shape === "arch") {
    return (
      <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-90">
        <path d="M 38 115 V 54 A 42 42 0 0 1 122 54 V 115 Z" style={{ fill: accent }} fillOpacity="0.1" />
        <path d="M 56 115 V 62 A 24 24 0 0 1 104 62 V 115 Z" style={{ fill: accent }} fillOpacity="0.09" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-90">
      <circle cx="106" cy="58" r="44" style={{ fill: accent }} fillOpacity="0.075" />
      <circle cx="106" cy="58" r="24" style={{ fill: accent }} fillOpacity="0.1" />
      <circle cx="106" cy="58" r="7" style={{ fill: accent }} fillOpacity="0.28" />
    </svg>
  );
}

const DEMO_TILES: readonly AdaptiveMediaTile[] = [
  {
    id: "studio",
    label: "Studio",
    surface: "var(--amg-s1)",
    accent: "var(--amg-a1)",
    content: <TileArtwork shape="horizon" accent="var(--amg-a1)" />,
  },
  {
    id: "light",
    label: "Light",
    surface: "var(--amg-s2)",
    accent: "var(--amg-a2)",
    content: <TileArtwork shape="planes" accent="var(--amg-a2)" />,
  },
  {
    id: "form",
    label: "Form",
    surface: "var(--amg-s3)",
    accent: "var(--amg-a3)",
    content: <TileArtwork shape="arch" accent="var(--amg-a3)" />,
  },
  {
    id: "depth",
    label: "Depth",
    surface: "var(--amg-s4)",
    accent: "var(--amg-a4)",
    content: <TileArtwork shape="rings" accent="var(--amg-a4)" />,
  },
];

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const gridRef = useRef<AdaptiveMediaGridHandle | null>(null);

  useEffect(() => {
    const handle = gridRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) handle?.reset();
      return;
    }

    let active = true;
    let step = 0;
    let timerId: number | null = null;

    const schedule = (waitMs: number) => {
      timerId = window.setTimeout(() => {
        timerId = null;
        if (!active) return;
        if (document.hidden) {
          schedule(900);
          return;
        }

        const g = gridRef.current;
        if (!g) return;
        const beat = step % 6;
        step += 1;

        if (beat === 0) {
          g.changeCount(1, false);
          schedule(1050);
        } else if (beat === 1) {
          g.changeCount(2, false);
          schedule(1150);
        } else if (beat === 2) {
          g.changeCount(3, false);
          schedule(1150);
        } else if (beat === 3) {
          g.promoteSlotToHero(2, false);
          schedule(1250);
        } else if (beat === 4) {
          g.changeCount(4, false);
          schedule(1350);
        } else {
          g.changeCount(3, false);
          schedule(1200);
        }
      }, waitMs);
    };

    schedule(860);
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 select-none"
    >
      <AdaptiveMediaGrid
        ref={gridRef}
        items={DEMO_TILES}
        disabled={!interactive}
        className="w-full max-w-[460px]"
      />
    </div>
  );
}
