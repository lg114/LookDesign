"use client";

import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { SnapDetentBottomSheet, type SheetDetent } from "./SnapDetentBottomSheet";

const SEQUENCE: readonly SheetDetent[] = [1, 2, 0];
const DELAYS: readonly number[] = [1300, 1650, 1200];

const TRACKS = [
  {
    id: "slow-horizon",
    title: "Slow Horizon",
    artist: "Nora Lind",
    elapsed: "1:18",
    duration: "3:42",
    progress: 0.35,
    lyricA: "Lights stay soft along the quay",
    lyricB: "Every quiet note drifts home",
  },
  {
    id: "glass-harbor",
    title: "Glass Harbor",
    artist: "Tomoko Sato",
    elapsed: "0:54",
    duration: "4:06",
    progress: 0.22,
    lyricA: "Rain collects beneath the glass",
    lyricB: "Half a mile from morning light",
  },
  {
    id: "low-tide",
    title: "Low Tide",
    artist: "Felix Park",
    elapsed: "2:04",
    duration: "3:28",
    progress: 0.59,
    lyricA: "Static fades behind the door",
    lyricB: "Stillness settles in the room",
  },
] as const;

const ALBUM_ART = (
  <svg viewBox="0 0 228 192" fill="none" aria-hidden="true" className="h-full w-full">
    <defs>
      <linearGradient id="sdbs-sky" x1="0" y1="0" x2="228" y2="192" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1D2230" />
        <stop offset="55%" stopColor="#191D26" />
        <stop offset="100%" stopColor="#14161C" />
      </linearGradient>
      <radialGradient id="sdbs-orb" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(152 54) scale(56)">
        <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.32" />
        <stop offset="55%" stopColor="#64748B" stopOpacity="0.1" />
        <stop offset="100%" stopColor="#1D2230" stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect width="228" height="192" fill="url(#sdbs-sky)" />
    <circle cx="152" cy="54" r="56" fill="url(#sdbs-orb)" />
    <circle cx="152" cy="54" r="17" fill="#CBD5E1" fillOpacity="0.18" />
    <path d="M-12 122 C44 96, 108 106, 162 84 C192 72, 214 78, 240 88 L240 192 L-12 192 Z" fill="#212632" />
    <path d="M-12 142 C58 118, 126 138, 240 112 L240 192 L-12 192 Z" fill="#181C24" />
  </svg>
);

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [detent, setDetent] = useState<SheetDetent>(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [trackIdx, setTrackIdx] = useState(0);
  const stepRef = useRef(0);

  const track = TRACKS[trackIdx];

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

    runStep(780);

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
        showIndicators={false}
        ariaLabel="Now playing music player with snap-detent bottom sheet"
        sheetLabel="Now playing sheet"
        backdrop={ALBUM_ART}
        onDetentChange={(next) => {
          stopAutoDemo();
          setDetent(next);
        }}
        onReset={() => {
          setIsPlaying(true);
          setTrackIdx(0);
        }}
        header={
          <div className="flex w-full items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-[12.5px] leading-[1.2] font-semibold tracking-[-0.015em] text-[#F5F5F5]">
                {track.title}
              </div>
              <div className="mt-[2px] truncate text-[10.5px] leading-none text-[#8F8F8F]">
                {track.artist}
              </div>
            </div>

            <button
              type="button"
              disabled={!interactive || detent > 0}
              tabIndex={interactive && detent === 0 ? 0 : -1}
              aria-hidden={detent > 0 || undefined}
              aria-label={isPlaying ? "Pause" : "Play"}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive || detent > 0) return;
                stopAutoDemo();
                setIsPlaying((v) => !v);
              }}
              className={`inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-white/[0.1] text-[#FAFAFA] transition-[opacity,transform,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-white/75 motion-reduce:transition-none ${
                detent > 0
                  ? "pointer-events-none scale-75 opacity-0"
                  : interactive
                    ? "cursor-pointer scale-100 opacity-100 [@media(hover:hover)]:hover:bg-white/[0.16]"
                    : "pointer-events-none scale-100 opacity-100"
              }`}
            >
              {isPlaying ? (
                <Pause className="h-[11px] w-[11px] fill-current" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Play className="h-[11px] w-[11px] translate-x-[0.5px] fill-current" strokeWidth={2} aria-hidden="true" />
              )}
            </button>
          </div>
        }
        halfContent={({ isHalfOrFull, disabled, announce }) => (
          <div className="flex flex-col gap-[8px]">
            <div className="flex flex-col gap-[4px]">
              <div className="relative h-[3px] w-full overflow-hidden rounded-full bg-white/[0.12]">
                <div
                  className="h-full rounded-full bg-[#FAFAFA] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                  style={{ width: `${Math.round(track.progress * 100)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[9.5px] leading-none text-[#848484] tabular-nums">
                <span>{track.elapsed}</span>
                <span>{track.duration}</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-[18px]">
              <button
                type="button"
                disabled={disabled || !isHalfOrFull}
                tabIndex={!disabled && isHalfOrFull ? 0 : -1}
                aria-label="Previous track"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (disabled) return;
                  const next = (trackIdx - 1 + TRACKS.length) % TRACKS.length;
                  setTrackIdx(next);
                  announce(`Playing ${TRACKS[next].title}`);
                }}
                className={`inline-flex h-[24px] w-[24px] items-center justify-center rounded-full text-[#CFCFCF] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-white/75 ${
                  !disabled && isHalfOrFull
                    ? "cursor-pointer [@media(hover:hover)]:hover:text-[#FAFAFA]"
                    : "pointer-events-none"
                }`}
              >
                <SkipBack className="h-[13px] w-[13px] fill-current" strokeWidth={1.8} aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={disabled || !isHalfOrFull}
                tabIndex={!disabled && isHalfOrFull ? 0 : -1}
                aria-label={isPlaying ? "Pause" : "Play"}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (disabled) return;
                  const next = !isPlaying;
                  setIsPlaying(next);
                  announce(next ? "Playing" : "Paused");
                }}
                className={`inline-flex h-[28px] w-[28px] items-center justify-center rounded-full bg-[#FAFAFA] text-[#141414] transition-transform duration-150 active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-white/75 ${
                  !disabled && isHalfOrFull ? "cursor-pointer" : "pointer-events-none"
                }`}
              >
                {isPlaying ? (
                  <Pause className="h-[12px] w-[12px] fill-current" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Play className="h-[12px] w-[12px] translate-x-[0.5px] fill-current" strokeWidth={2} aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                disabled={disabled || !isHalfOrFull}
                tabIndex={!disabled && isHalfOrFull ? 0 : -1}
                aria-label="Next track"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (disabled) return;
                  const next = (trackIdx + 1) % TRACKS.length;
                  setTrackIdx(next);
                  announce(`Playing ${TRACKS[next].title}`);
                }}
                className={`inline-flex h-[24px] w-[24px] items-center justify-center rounded-full text-[#CFCFCF] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-white/75 ${
                  !disabled && isHalfOrFull
                    ? "cursor-pointer [@media(hover:hover)]:hover:text-[#FAFAFA]"
                    : "pointer-events-none"
                }`}
              >
                <SkipForward className="h-[13px] w-[13px] fill-current" strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
        fullContent={
          <div className="flex flex-col gap-[4px] rounded-[10px] bg-white/[0.045] px-[10px] py-[7px]">
            <div className="truncate text-[11px] leading-[1.35] font-medium text-[#E8E8E8]">
              {track.lyricA}
            </div>
            <div className="truncate text-[10.5px] leading-[1.35] text-[#7D7D7D]">
              {track.lyricB}
            </div>
          </div>
        }
      />
    </div>
  );
}
