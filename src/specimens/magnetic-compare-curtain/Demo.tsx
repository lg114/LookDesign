"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  MagneticCompareCurtain,
  type MagneticCompareCurtainHandle,
} from "./MagneticCompareCurtain";

// Shared widescreen architectural landscape geometry (viewBox -112 0 480 164 so wide hero cards never crop reflections)
const SCENE_VIEWBOX = "-112 0 480 164";
const FAR_RIDGE = "M -112 106 Q -56 76 0 112 Q 44 68 96 92 Q 128 106 160 88 Q 210 62 256 102 Q 312 72 368 108 L 368 128 L -112 128 Z";
const MID_RIDGE = "M -112 114 Q -52 92 0 119 Q 52 88 108 111 Q 146 122 196 97 Q 228 84 256 108 Q 310 88 368 116 L 368 128 L -112 128 Z";
const SHORE_BANK = "M -112 123 Q -54 117 0 125 Q 68 118 128 124 Q 190 130 256 120 Q 312 115 368 123 L 368 128 L -112 128 Z";

const STARS = [
  [-86, 26, 0.9, 0.65],
  [-48, 18, 1.0, 0.72],
  [-22, 46, 0.75, 0.5],
  [24, 22, 1.0, 0.85],
  [48, 38, 0.8, 0.55],
  [66, 18, 1.2, 0.9],
  [88, 34, 0.75, 0.6],
  [36, 56, 0.85, 0.5],
  [104, 16, 0.9, 0.7],
  [16, 44, 0.7, 0.45],
  [78, 52, 0.75, 0.45],
  [158, 22, 0.95, 0.75],
  [186, 16, 1.15, 0.82],
  [214, 34, 0.8, 0.6],
  [236, 20, 1.05, 0.8],
  [276, 30, 0.9, 0.68],
  [308, 18, 1.05, 0.74],
  [342, 42, 0.8, 0.52],
] as const;

const WINDOWS = [
  { x: 97, y: 111, w: 12, h: 9 },
  { x: 113, y: 111, w: 12, h: 9 },
  { x: 131, y: 111, w: 12, h: 9 },
] as const;

const DOOR = { x: 147, y: 111, w: 10, h: 14 } as const;

const TREES = [
  { cx: 34, baseY: 125, w: 11, h: 24 },
  { cx: 48, baseY: 125, w: 9, h: 19 },
  { cx: 206, baseY: 125, w: 10, h: 22 },
  { cx: 221, baseY: 124, w: 13, h: 27 },
] as const;

function NightScene({ idPrefix }: { idPrefix: string }) {
  const skyId = `${idPrefix}-n-sky`;
  const lakeId = `${idPrefix}-n-lake`;
  const haloId = `${idPrefix}-n-halo`;
  const moonWaterId = `${idPrefix}-n-mwater`;
  const winGlowId = `${idPrefix}-n-wglow`;
  const winReflId = `${idPrefix}-n-wrefl`;
  return (
    <svg viewBox={SCENE_VIEWBOX} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="block h-full w-full">
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0C1120" />
          <stop offset="56%" stopColor="#17223B" />
          <stop offset="100%" stopColor="#263558" />
        </linearGradient>
        <linearGradient id={lakeId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1D2A47" />
          <stop offset="45%" stopColor="#131D35" />
          <stop offset="100%" stopColor="#0B1120" />
        </linearGradient>
        <radialGradient id={haloId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.28" />
          <stop offset="48%" stopColor="#93C5FD" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#93C5FD" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={moonWaterId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#BFD3EE" stopOpacity="0.22" />
          <stop offset="55%" stopColor="#6084B8" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#6084B8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={winGlowId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FDE1A3" />
          <stop offset="100%" stopColor="#E5A248" />
        </linearGradient>
        <linearGradient id={winReflId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F4BC64" stopOpacity="0.44" />
          <stop offset="55%" stopColor="#D49540" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#946528" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect x="-112" y="0" width="480" height="164" fill={`url(#${skyId})`} />

      {STARS.map(([cx, cy, r, op], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill="#E8EEF8" fillOpacity={op} />
      ))}

      {/* Moon centered precisely on the 50% split axis */}
      <circle cx="128" cy="44" r="36" fill={`url(#${haloId})`} />
      <circle cx="128" cy="44" r="14" fill="#E8EEF8" />
      <circle cx="123.5" cy="41" r="2.2" fill="#CBD5E1" fillOpacity="0.55" />
      <circle cx="131" cy="49" r="1.6" fill="#CBD5E1" fillOpacity="0.45" />

      {/* Layered mountain silhouette */}
      <path d={FAR_RIDGE} fill="#1C2742" />
      <path d={MID_RIDGE} fill="#141D33" />
      <path d={SHORE_BANK} fill="#0E1526" />

      {/* Minimalist lakeside pines */}
      {TREES.map((t, i) => (
        <polygon
          key={i}
          points={`${t.cx},${t.baseY - t.h} ${t.cx - t.w / 2},${t.baseY} ${t.cx + t.w / 2},${t.baseY}`}
          fill="#0B111F"
        />
      ))}

      {/* Modernist lakeside pavilion (moon-separated slate planes + warm tungsten glow) */}
      <rect x="85" y="102" width="86" height="4.5" rx="1.5" fill="#2F3F63" />
      <rect x="86.5" y="102" width="83" height="1" rx="0.5" fill="#7D96C4" fillOpacity="0.48" />
      <rect x="90" y="106.5" width="76" height="18.5" fill="#1D2944" />
      <rect x="128" y="106.5" width="38" height="18.5" fill="#162038" />
      {/* Subtle eaves underside shadow */}
      <rect x="90" y="106.5" width="76" height="2" fill="#0A101E" fillOpacity="0.42" />
      {/* Grounded stone dock terrace */}
      <rect x="82" y="125" width="92" height="3" rx="0.8" fill="#2A3856" />

      {WINDOWS.map((win, i) => (
        <rect
          key={i}
          x={win.x}
          y={win.y}
          width={win.w}
          height={win.h}
          rx="1.2"
          fill={`url(#${winGlowId})`}
          fillOpacity={i === 2 ? 0.88 : 0.96}
        />
      ))}
      {/* Solid dark timber door with subtle narrow warm sidelight glass */}
      <rect x={DOOR.x} y={DOOR.y} width={DOOR.w} height={DOOR.h} rx="1" fill="#242938" />
      <rect x={DOOR.x + 2.5} y={DOOR.y + 2} width={5} height={5} rx="0.6" fill="#E8AE5A" fillOpacity="0.62" />

      {/* Calm reflective night lake */}
      <rect x="-112" y="128" width="480" height="36" fill={`url(#${lakeId})`} />
      {/* Soft moonlight shimmer pool widening toward the foreground */}
      <ellipse cx="128" cy="158" rx="64" ry="15" fill={`url(#${moonWaterId})`} />
      {/* Soft shoreline ripple edge */}
      <rect x="-112" y="128" width="480" height="0.8" fill="#647DAA" fillOpacity="0.24" />

      {/* True vertically-inverted pavilion reflection directly beneath dock (y=128..145) */}
      <rect x="82" y="128.8" width="92" height="2" fill="#23304C" fillOpacity="0.45" />
      <rect x="90" y="130.8" width="76" height="11.2" fill="#10182B" fillOpacity="0.52" />
      <rect x="85" y="142" width="86" height="2.6" fill="#0B1120" fillOpacity="0.34" />

      {/* Inverted amber window reflections (offset downward past solid lower wall gap) */}
      {WINDOWS.map((win, i) => (
        <g key={i}>
          <rect x={win.x} y="133.5" width={win.w} height="6.8" rx="0.7" fill={`url(#${winReflId})`} />
          <rect x={win.x + 0.5} y="134.4" width={win.w - 1} height="1.3" rx="0.65" fill="#FDE1A3" fillOpacity="0.36" />
          <rect x={win.x + 1.2} y="137.4" width={win.w - 2.4} height="1.1" rx="0.55" fill="#F4BC64" fillOpacity="0.22" />
        </g>
      ))}
      {/* Inverted door reflection (sidelight glass near the bottom because it sits at the top of the door) */}
      <rect x={DOOR.x} y="130.8" width={DOOR.w} height="9.2" rx="0.7" fill="#182032" fillOpacity="0.45" />
      <rect x={DOOR.x + 2.5} y="135.8" width={5} height="2.8" rx="0.5" fill="#E8AE5A" fillOpacity="0.28" />

      {/* Moon shimmer trail fanning wider toward the viewer in perspective */}
      <rect x="120" y="147.2" width="16" height="1.2" rx="0.6" fill="#E2ECFA" fillOpacity="0.34" />
      <rect x="115" y="151.1" width="26" height="1.4" rx="0.7" fill="#D5E2F5" fillOpacity="0.26" />
      <rect x="109" y="155.4" width="38" height="1.6" rx="0.8" fill="#C4D6EE" fillOpacity="0.18" />
      <rect x="102" y="159.9" width="52" height="1.8" rx="0.9" fill="#B5CBE8" fillOpacity="0.1" />
    </svg>
  );
}

function DayScene({ idPrefix }: { idPrefix: string }) {
  const skyId = `${idPrefix}-d-sky`;
  const lakeId = `${idPrefix}-d-lake`;
  const haloId = `${idPrefix}-d-halo`;
  const sunWaterId = `${idPrefix}-d-swater`;
  const glassId = `${idPrefix}-d-glass`;
  const facadeReflId = `${idPrefix}-d-frefl`;
  return (
    <svg viewBox={SCENE_VIEWBOX} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="block h-full w-full">
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#A9C8E4" />
          <stop offset="56%" stopColor="#DCE6EC" />
          <stop offset="100%" stopColor="#F6DEC2" />
        </linearGradient>
        <linearGradient id={lakeId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D3DFE6" />
          <stop offset="48%" stopColor="#A9C0D2" />
          <stop offset="100%" stopColor="#819CB5" />
        </linearGradient>
        <radialGradient id={haloId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.62" />
          <stop offset="46%" stopColor="#F5B64C" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#F5B64C" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={sunWaterId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FCD88B" stopOpacity="0.58" />
          <stop offset="52%" stopColor="#F4C77A" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#F4C77A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={glassId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#A8C6DF" />
          <stop offset="100%" stopColor="#6E8FA9" />
        </linearGradient>
        <linearGradient id={facadeReflId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F5F1E8" stopOpacity="0.34" />
          <stop offset="65%" stopColor="#DFDAD0" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#DFDAD0" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect x="-112" y="0" width="480" height="164" fill={`url(#${skyId})`} />

      {/* Whisper-soft morning clouds */}
      <path
        d="M 164 42 h 34 a 6 6 0 0 0 -1 -12 a 9 9 0 0 0 -17 -2 a 6.5 6.5 0 0 0 -16 14 Z"
        fill="#FFFFFF"
        fillOpacity="0.6"
      />
      <path
        d="M 38 48 h 28 a 5 5 0 0 0 -1 -10 a 7.5 7.5 0 0 0 -14 -1.5 a 5 5 0 0 0 -13 11.5 Z"
        fill="#FFFFFF"
        fillOpacity="0.46"
      />

      {/* Sun centered on the exact same (128, 44) axis */}
      <circle cx="128" cy="44" r="40" fill={`url(#${haloId})`} />
      <circle cx="128" cy="44" r="14" fill="#FDE08B" />
      <circle cx="128" cy="44" r="10.5" fill="#FFF3C4" fillOpacity="0.7" />

      {/* Layered sunlit mountain ridges */}
      <path d={FAR_RIDGE} fill="#9EB7CE" />
      <path d={MID_RIDGE} fill="#6F8DA8" />
      <path d={SHORE_BANK} fill="#46627B" />

      {/* Minimalist pines */}
      {TREES.map((t, i) => (
        <polygon
          key={i}
          points={`${t.cx},${t.baseY - t.h} ${t.cx - t.w / 2},${t.baseY} ${t.cx + t.w / 2},${t.baseY}`}
          fill="#2E4A5E"
        />
      ))}

      {/* Sunlit modernist pavilion matching Night geometry pixel-for-pixel */}
      <rect x="85" y="102" width="86" height="4.5" rx="1.5" fill="#516475" />
      <rect x="86.5" y="102" width="83" height="1" rx="0.5" fill="#8EA2B4" fillOpacity="0.62" />
      <rect x="90" y="106.5" width="76" height="18.5" fill="#EAE6DE" />
      <rect x="128" y="106.5" width="38" height="18.5" fill="#F7F4EE" />
      {/* Subtle eaves underside shadow */}
      <rect x="90" y="106.5" width="76" height="2" fill="#37485C" fillOpacity="0.14" />
      {/* Grounded limestone dock terrace */}
      <rect x="82" y="125" width="92" height="3" rx="0.8" fill="#C9C5BC" />

      {WINDOWS.map((win, i) => (
        <rect
          key={i}
          x={win.x}
          y={win.y}
          width={win.w}
          height={win.h}
          rx="1.2"
          fill={`url(#${glassId})`}
        />
      ))}
      {/* Matching architectural timber/slate door with sky-lit glass panel */}
      <rect x={DOOR.x} y={DOOR.y} width={DOOR.w} height={DOOR.h} rx="1" fill="#566370" />
      <rect x={DOOR.x + 2.5} y={DOOR.y + 2} width={5} height={5} rx="0.6" fill="#A8C6DF" />

      {/* Warm sunlit morning lake */}
      <rect x="-112" y="128" width="480" height="36" fill={`url(#${lakeId})`} />
      {/* Warm golden sun sheen widening toward the foreground */}
      <ellipse cx="128" cy="158" rx="68" ry="16" fill={`url(#${sunWaterId})`} />
      {/* Soft shoreline ripple edge */}
      <rect x="-112" y="128" width="480" height="0.8" fill="#FFFFFF" fillOpacity="0.46" />

      {/* True vertically-inverted pavilion reflection directly beneath dock (1:1 with Night) */}
      <rect x="82" y="128.8" width="92" height="2" fill="#BDB8AE" fillOpacity="0.34" />
      <rect x="90" y="130.8" width="76" height="11.2" fill={`url(#${facadeReflId})`} />
      <rect x="85" y="142" width="86" height="2.6" fill="#4E657A" fillOpacity="0.18" />

      {/* Inverted sky-glass window reflections (offset past solid lower wall gap) */}
      {WINDOWS.map((win, i) => (
        <g key={i}>
          <rect x={win.x + 0.5} y="134.4" width={win.w - 1} height="1.3" rx="0.65" fill="#6E8FA9" fillOpacity="0.3" />
          <rect x={win.x + 1.2} y="137.4" width={win.w - 2.4} height="1.1" rx="0.55" fill="#6E8FA9" fillOpacity="0.18" />
        </g>
      ))}
      {/* Inverted door reflection matching Night */}
      <rect x={DOOR.x} y="130.8" width={DOOR.w} height="9.2" rx="0.7" fill="#566370" fillOpacity="0.22" />
      <rect x={DOOR.x + 2.5} y="135.8" width={5} height="2.8" rx="0.5" fill="#9BC0DC" fillOpacity="0.34" />

      {/* Sun shimmer trail fanning wider toward the viewer (1:1 with Night's moon shimmer) */}
      <rect x="120" y="147.2" width="16" height="1.2" rx="0.6" fill="#FFF0B8" fillOpacity="0.74" />
      <rect x="115" y="151.1" width="26" height="1.4" rx="0.7" fill="#FDE08B" fillOpacity="0.56" />
      <rect x="109" y="155.4" width="38" height="1.6" rx="0.8" fill="#FBD372" fillOpacity="0.36" />
      <rect x="102" y="159.9" width="52" height="1.8" rx="0.9" fill="#F7C55D" fillOpacity="0.2" />
    </svg>
  );
}

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const idPrefix = useId();
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const curtainRef = useRef<MagneticCompareCurtainHandle | null>(null);
  const [pos, setPos] = useState(0.5);

  const beforeNode = useMemo(() => <NightScene idPrefix={idPrefix} />, [idPrefix]);
  const afterNode = useMemo(() => <DayScene idPrefix={idPrefix} />, [idPrefix]);

  // Autonomous sweep slicing seamlessly between Night and Day settling back at 50%
  useEffect(() => {
    const handle = curtainRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) {
        setPos(0.5);
        handle?.reset();
      }
      return;
    }

    let cancelled = false;
    let timers: number[] = [];
    const wait = (ms: number, fn: () => void) => {
      timers.push(
        window.setTimeout(() => {
          if (!cancelled) fn();
        }, ms)
      );
    };

    const runCycle = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
      if (cancelled) return;
      if (document.hidden) {
        wait(900, runCycle);
        return;
      }

      wait(520, () => {
        setPos(0.18);
        wait(1050, () => {
          setPos(0.84);
          wait(1100, () => {
            setPos(0.5);
            wait(1500, runCycle);
          });
        });
      });
    };

    runCycle();
    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      onDoubleClickCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 py-3 select-none"
    >
      <MagneticCompareCurtain
        ref={curtainRef}
        position={pos}
        before={beforeNode}
        after={afterNode}
        showLabels={false}
        ariaLabel="Compare night and day landscape"
        disabled={!interactive}
        className="h-full max-h-[208px] w-full max-w-[600px]"
        onPositionChange={(next) => {
          stopAutoDemo();
          setPos(next);
        }}
      />
    </div>
  );
}
