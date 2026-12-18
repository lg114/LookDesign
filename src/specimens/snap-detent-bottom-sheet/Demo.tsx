"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bookmark, Clock, MapPin, Navigation, Share2, Wifi } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { SnapDetentBottomSheet, type SheetDetent } from "./SnapDetentBottomSheet";

const SEQUENCE: readonly SheetDetent[] = [1, 2, 0];
const DELAYS: readonly number[] = [1150, 1450, 1150];

const MAP_BACKDROP = (
  <svg viewBox="0 0 228 192" fill="none" aria-hidden="true" className="h-full w-full">
    <rect x="134" y="16" width="72" height="50" rx="10" fill="#1F2421" />
    <rect x="18" y="88" width="54" height="44" rx="8" fill="#202020" />
    <path
      d="M -10 56 L 238 42 M -10 112 L 238 104 M 78 -8 L 96 198 M 156 -8 L 146 198"
      stroke="#262626"
      strokeWidth="4.5"
      strokeLinecap="round"
    />
    <path d="M 16 14 L 220 90" stroke="#222222" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="114" cy="68" r="14" fill="#FAFAFA" fillOpacity="0.1" />
    <circle cx="114" cy="68" r="5" fill="#FAFAFA" />
  </svg>
);

const MAP_BADGE = (
  <div className="inline-flex items-center gap-[5px] rounded-full bg-[#242424]/95 px-[9px] py-[4px] text-[10.5px] font-medium tracking-[-0.01em] text-[#C8C8C8]">
    <MapPin className="h-[10.5px] w-[10.5px] text-[#FAFAFA]" strokeWidth={2.3} aria-hidden="true" />
    <span>SoMa District</span>
  </div>
);

const FULL_ROWS = (
  <div className="flex flex-col gap-[6px]">
    <div className="flex items-center gap-[8px] rounded-[10px] bg-[#2C2C2C] px-[10px] py-[7px]">
      <Clock className="h-[12px] w-[12px] shrink-0 text-[#9A9A9A]" strokeWidth={2} aria-hidden="true" />
      <span className="truncate text-[11px] leading-none text-[#DCDCDC]">
        Open until 6:00 PM · Quiet seating
      </span>
    </div>
    <div className="flex items-center gap-[8px] rounded-[10px] bg-[#2C2C2C] px-[10px] py-[7px]">
      <Wifi className="h-[12px] w-[12px] shrink-0 text-[#9A9A9A]" strokeWidth={2} aria-hidden="true" />
      <span className="truncate text-[11px] leading-none text-[#DCDCDC]">
        Fast Wi-Fi · Power at bar seats
      </span>
    </div>
  </div>
);

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [detent, setDetent] = useState<SheetDetent>(0);
  const [saved, setSaved] = useState(false);
  const stepRef = useRef(0);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setDetent(0);
      }
      return;
    }

    let active = true;
    let timerId: number | null = null;

    const runStep = (waitMs: number) => {
      timerId = window.setTimeout(() => {
        timerId = null;
        if (!active) return;
        if (document.hidden) {
          runStep(900);
          return;
        }
        const idx = stepRef.current % SEQUENCE.length;
        setDetent(SEQUENCE[idx]);
        stepRef.current += 1;
        runStep(DELAYS[idx]);
      }, waitMs);
    };

    runStep(760);

    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <SnapDetentBottomSheet
        detent={detent}
        disabled={!interactive}
        ariaLabel="Map place details with snap-detent bottom sheet"
        sheetLabel="Place details sheet"
        backdrop={MAP_BACKDROP}
        backdropBadge={MAP_BADGE}
        title="Sightglass Studio"
        subtitle={
          <>
            <span className="h-[5px] w-[5px] rounded-full bg-[#22C55E]" />
            <span>Open · Coffee &amp; Roastery</span>
          </>
        }
        onDetentChange={(next) => {
          stopAutoDemo();
          setDetent(next);
        }}
        onReset={() => setSaved(false)}
        halfContent={({ isHalfOrFull, disabled, snapToDetent, announce }) => (
          <div className="grid grid-cols-3 gap-[6px]">
            <button
              type="button"
              disabled={disabled || !isHalfOrFull}
              tabIndex={!disabled && isHalfOrFull ? 0 : -1}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (disabled) return;
                snapToDetent(2, { announce: true });
              }}
              className={`flex h-[38px] flex-col items-center justify-center gap-[3px] rounded-[11px] bg-[#FAFAFA] text-[#141414] transition-transform duration-150 active:scale-[0.96] ${
                !disabled && isHalfOrFull ? "cursor-pointer" : "pointer-events-none"
              }`}
            >
              <Navigation className="h-[12px] w-[12px]" strokeWidth={2.3} aria-hidden="true" />
              <span className="text-[10px] leading-none font-semibold">Route</span>
            </button>

            <button
              type="button"
              disabled={disabled || !isHalfOrFull}
              tabIndex={!disabled && isHalfOrFull ? 0 : -1}
              aria-pressed={saved}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (disabled) return;
                setSaved((s) => {
                  const next = !s;
                  announce(next ? "Saved place" : "Removed from saved");
                  return next;
                });
              }}
              className={`flex h-[38px] flex-col items-center justify-center gap-[3px] rounded-[11px] transition-colors duration-150 ${
                saved
                  ? "bg-[#383838] text-[#FAFAFA]"
                  : "bg-[#2E2E2E] text-[#D8D8D8] [@media(hover:hover)]:hover:bg-[#363636]"
              } ${!disabled && isHalfOrFull ? "cursor-pointer" : "pointer-events-none"}`}
            >
              <Bookmark className={`h-[12px] w-[12px] ${saved ? "fill-current" : ""}`} strokeWidth={2.1} aria-hidden="true" />
              <span className="text-[10px] leading-none font-medium">{saved ? "Saved" : "Save"}</span>
            </button>

            <button
              type="button"
              disabled={disabled || !isHalfOrFull}
              tabIndex={!disabled && isHalfOrFull ? 0 : -1}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (disabled) return;
                announce("Share link copied");
              }}
              className={`flex h-[38px] flex-col items-center justify-center gap-[3px] rounded-[11px] bg-[#2E2E2E] text-[#D8D8D8] transition-colors duration-150 [@media(hover:hover)]:hover:bg-[#363636] ${
                !disabled && isHalfOrFull ? "cursor-pointer" : "pointer-events-none"
              }`}
            >
              <Share2 className="h-[12px] w-[12px]" strokeWidth={2.1} aria-hidden="true" />
              <span className="text-[10px] leading-none font-medium">Share</span>
            </button>
          </div>
        )}
        fullContent={FULL_ROWS}
      />
    </div>
  );
}
