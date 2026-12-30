"use client";

import React, { memo, useEffect, useId, useRef, useState } from "react";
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

const AlbumArt = memo(function AlbumArt() {
  const uid = useId().replace(/:/g, "");
  const skyId = `${uid}-sky`;
  const orbId = `${uid}-orb`;
  return (
    <svg
      viewBox="0 0 228 192"
      fill="none"
      aria-hidden="true"
      className="h-full w-full [--art-hill-1:#C3CFDE] [--art-hill-2:#B2C0D2] [--art-orb-0:rgba(255,255,255,0.75)] [--art-orb-1:rgba(255,255,255,0.28)] [--art-orb-2:rgba(215,226,238,0)] [--art-sky-0:#D7E2EE] [--art-sky-1:#E3E9F0] [--art-sky-2:#EEF1F5] [--art-sun:rgba(255,255,255,0.88)] dark:[--art-hill-1:#212632] dark:[--art-hill-2:#181C24] dark:[--art-orb-0:rgba(148,163,184,0.32)] dark:[--art-orb-1:rgba(100,116,139,0.1)] dark:[--art-orb-2:rgba(29,34,48,0)] dark:[--art-sky-0:#1D2230] dark:[--art-sky-1:#191D26] dark:[--art-sky-2:#14161C] dark:[--art-sun:rgba(203,213,225,0.18)]"
    >
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="228" y2="192" gradientUnits="userSpaceOnUse">
          <stop offset="0%" style={{ stopColor: "var(--art-sky-0)" }} />
          <stop offset="55%" style={{ stopColor: "var(--art-sky-1)" }} />
          <stop offset="100%" style={{ stopColor: "var(--art-sky-2)" }} />
        </linearGradient>
        <radialGradient id={orbId} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(152 54) scale(56)">
          <stop offset="0%" style={{ stopColor: "var(--art-orb-0)" }} />
          <stop offset="55%" style={{ stopColor: "var(--art-orb-1)" }} />
          <stop offset="100%" style={{ stopColor: "var(--art-orb-2)" }} />
        </radialGradient>
      </defs>
      <rect width="228" height="192" fill={`url(#${skyId})`} />
      <circle cx="152" cy="54" r="56" fill={`url(#${orbId})`} />
      <circle cx="152" cy="54" r="17" style={{ fill: "var(--art-sun)" }} />
      <path d="M-12 122 C44 96, 108 106, 162 84 C192 72, 214 78, 240 88 L240 192 L-12 192 Z" style={{ fill: "var(--art-hill-1)" }} />
      <path d="M-12 142 C58 118, 126 138, 240 112 L240 192 L-12 192 Z" style={{ fill: "var(--art-hill-2)" }} />
    </svg>
  );
});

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
        backdrop={<AlbumArt />}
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
              <div className="truncate text-[12.5px] leading-[1.2] font-semibold tracking-[-0.015em] text-[#141414] dark:text-[#F5F5F5]">
                {track.title}
              </div>
              <div className="mt-[2px] truncate text-[10.5px] leading-none text-[#666666] dark:text-[#8F8F8F]">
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
              className={`inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-[#141414] transition-[opacity,transform,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-black/35 motion-reduce:transition-none dark:bg-white/[0.1] dark:text-[#FAFAFA] dark:focus-visible:outline-white/75 ${
                detent > 0
                  ? "pointer-events-none scale-75 opacity-0"
                  : interactive
                    ? "cursor-pointer scale-100 opacity-100 [@media(hover:hover)]:hover:bg-black/[0.11] dark:[@media(hover:hover)]:hover:bg-white/[0.16]"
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
              <div className="relative h-[3px] w-full overflow-hidden rounded-full bg-black/[0.1] dark:bg-white/[0.12]">
                <div
                  className="h-full rounded-full bg-[#141414] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:bg-[#FAFAFA]"
                  style={{ width: `${Math.round(track.progress * 100)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[9.5px] leading-none text-[#737373] tabular-nums dark:text-[#848484]">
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
                className={`inline-flex h-[24px] w-[24px] items-center justify-center rounded-full text-[#525252] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-black/35 dark:text-[#CFCFCF] dark:focus-visible:outline-white/75 ${
                  !disabled && isHalfOrFull
                    ? "cursor-pointer [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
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
                className={`inline-flex h-[28px] w-[28px] items-center justify-center rounded-full bg-[#141414] text-[#FFFFFF] transition-transform duration-150 active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-black/35 dark:bg-[#FAFAFA] dark:text-[#141414] dark:focus-visible:outline-white/75 ${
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
                className={`inline-flex h-[24px] w-[24px] items-center justify-center rounded-full text-[#525252] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-black/35 dark:text-[#CFCFCF] dark:focus-visible:outline-white/75 ${
                  !disabled && isHalfOrFull
                    ? "cursor-pointer [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
                    : "pointer-events-none"
                }`}
              >
                <SkipForward className="h-[13px] w-[13px] fill-current" strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
        fullContent={
          <div className="flex flex-col gap-[4px] rounded-[10px] bg-black/[0.04] px-[10px] py-[7px] dark:bg-white/[0.045]">
            <div className="truncate text-[11px] leading-[1.35] font-medium text-[#141414] dark:text-[#E8E8E8]">
              {track.lyricA}
            </div>
            <div className="truncate text-[10.5px] leading-[1.35] text-[#737373] dark:text-[#7D7D7D]">
              {track.lyricB}
            </div>
          </div>
        }
      />
    </div>
  );
}
