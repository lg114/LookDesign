"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Bookmark, Clock, MapPin, Navigation, Share2, Wifi } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { capturePointer, clamp, releasePointer, stepDt } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";

type DetentIndex = 0 | 1 | 2;

const VIEWPORT_H = 192;
const DETENT_HEIGHTS: readonly [number, number, number] = [54, 116, 174];
const DETENT_LABELS: readonly [string, string, string] = ["Peek", "Half", "Full"];

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const force = (target - value) * stiffness - velocity * damping;
  const nextVel = velocity + force * dt;
  return [value + nextVel * dt, nextVel];
}

function nearestDetent(projectedH: number): DetentIndex {
  let best: DetentIndex = 0;
  let bestDist = Infinity;
  for (let i = 0; i < DETENT_HEIGHTS.length; i++) {
    const d = Math.abs(projectedH - DETENT_HEIGHTS[i]);
    if (d < bestDist) {
      bestDist = d;
      best = i as DetentIndex;
    }
  }
  return best;
}

export function SnapDetentBottomSheet({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  // Imperative DOM refs (zero JSX inline style conflict with rAF)
  const bgLayerRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const halfSectionRef = useRef<HTMLDivElement | null>(null);
  const fullSectionRef = useRef<HTMLDivElement | null>(null);
  const handleBarRef = useRef<HTMLSpanElement | null>(null);

  const [detent, setDetent] = useState<DetentIndex>(0);
  const [saved, setSaved] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  // React 19 StrictMode-safe refs
  const interactiveRef = useRef(interactive);
  const reducedRef = useRef(reducedMotion);
  const detentRef = useRef<DetentIndex>(detent);
  const prevInteractiveRef = useRef(interactive);

  const demoTimerRef = useRef<number | null>(null);

  // Pointer drag state
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startY: 0,
    baseH: DETENT_HEIGHTS[0],
    lastY: 0,
    lastTs: 0,
    velH: 0, // upward positive px/s
    moved: false,
  });

  // Imperative spring physics state
  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    h: DETENT_HEIGHTS[0],
    hVel: 0,
    targetH: DETENT_HEIGHTS[0],
    dragging: false,
  });

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    detentRef.current = detent;
  }, [detent]);

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const h = a.h;

    // Sheet translates up from bottom of viewport: y = VIEWPORT_H - h
    if (sheetRef.current) {
      const y = VIEWPORT_H - h;
      sheetRef.current.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
    }

    // Native iOS depth recession on the background map canvas as sheet climbs past Half toward Full
    const recess = clamp((h - 92) / (DETENT_HEIGHTS[2] - 92), 0, 1.08);
    if (bgLayerRef.current) {
      const scale = 1 - recess * 0.088;
      const shiftY = recess * 4.5;
      const radius = 22 - Math.min(recess, 1) * 5;
      bgLayerRef.current.style.transform = `translate3d(0, ${shiftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      bgLayerRef.current.style.opacity = clamp(1 - recess * 0.42, 0.45, 1).toFixed(3);
      bgLayerRef.current.style.borderRadius = `${radius.toFixed(1)}px`;
    }

    if (scrimRef.current) {
      scrimRef.current.style.opacity = clamp(recess * 0.34, 0, 0.4).toFixed(3);
    }

    // Progressive section reveals synchronized seamlessly to sheet height
    const halfProg = clamp((h - 68) / 36, 0, 1);
    if (halfSectionRef.current) {
      halfSectionRef.current.style.opacity = halfProg.toFixed(3);
      halfSectionRef.current.style.transform = `translate3d(0, ${((1 - halfProg) * 8).toFixed(2)}px, 0)`;
    }

    const fullProg = clamp((h - 126) / 38, 0, 1);
    if (fullSectionRef.current) {
      fullSectionRef.current.style.opacity = fullProg.toFixed(3);
      fullSectionRef.current.style.transform = `translate3d(0, ${((1 - fullProg) * 10).toFixed(2)}px, 0)`;
    }

    if (handleBarRef.current) {
      const stretch = a.dragging ? 1.14 : 1;
      handleBarRef.current.style.transform = `scaleX(${stretch.toFixed(3)})`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, a.lastTime);
      a.lastTime = now;

      if (reducedRef.current) {
        if (!a.dragging) {
          a.h = a.targetH;
          a.hVel = 0;
        }
        paintAll();
        a.rafId = 0;
        return;
      }

      if (!a.dragging) {
        const next = stepSpring(a.h, a.hVel, a.targetH, 360, 29, dt);
        a.h = next[0];
        a.hVel = next[1];
      }

      paintAll();

      const settled =
        !a.dragging && Math.abs(a.h - a.targetH) < 0.12 && Math.abs(a.hVel) < 0.6;

      if (settled) {
        a.h = a.targetH;
        a.hVel = 0;
        paintAll();
        a.rafId = 0;
        return;
      }

      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    const a = animRef.current;
    return () => {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, []);

  const snapToDetent = useCallback(
    (next: DetentIndex, options?: { announce?: boolean; velH?: number }) => {
      const a = animRef.current;
      a.dragging = false;
      a.targetH = DETENT_HEIGHTS[next];
      if (typeof options?.velH === "number") {
        a.hVel = clamp(options.velH, -920, 920);
      }
      detentRef.current = next;
      setDetent(next);
      if (options?.announce) {
        setLiveStatus(`Sheet ${DETENT_LABELS[next]}`);
      }
      kickLoop();
    },
    [kickLoop]
  );

  // Clean up drags & reset state when interactivity disables
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      dragRef.current.active = false;
      setLiveStatus("");
      setSaved(false);
      snapToDetent(0, { announce: false, velH: 0 });
    }
  }, [interactive, snapToDetent]);

  // Autonomous showcase: Peek -> Half -> Full (showing depth recession) -> Peek
  useEffect(() => {
    if (!runAutoDemo) {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (!userTookControl) {
        snapToDetent(0, { announce: false, velH: 0 });
      }
      return;
    }

    let active = true;
    const sequence: readonly DetentIndex[] = [1, 2, 0];
    const delays: readonly number[] = [1150, 1450, 1150];
    let step = 0;

    const runStep = (waitMs: number) => {
      demoTimerRef.current = window.setTimeout(() => {
        demoTimerRef.current = null;
        if (!active) return;
        if (document.hidden) {
          runStep(900);
          return;
        }
        const idx = step % sequence.length;
        snapToDetent(sequence[idx], { announce: false });
        step += 1;
        runStep(delays[idx]);
      }, waitMs);
    };

    runStep(760);

    return () => {
      active = false;
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
    };
  }, [runAutoDemo, userTookControl, snapToDetent]);

  // Pointer drag handlers on the bottom sheet
  const handleSheetPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!interactiveRef.current) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      e.stopPropagation();
      stopAutoDemo();
      capturePointer(e.currentTarget, e.pointerId);

      const a = animRef.current;
      a.dragging = true;
      a.hVel = 0;

      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startY: e.clientY,
        baseH: a.h,
        lastY: e.clientY,
        lastTs: performance.now(),
        velH: 0,
        moved: false,
      };
      paintAll();
    },
    [stopAutoDemo, paintAll]
  );

  const handleSheetPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;

      const dy = e.clientY - d.startY;
      if (Math.abs(dy) > 4) d.moved = true;

      const now = performance.now();
      const dtMs = Math.max(4, now - d.lastTs);
      // Upward drag = positive height velocity
      const instantVelH = ((d.lastY - e.clientY) / dtMs) * 1000;
      d.velH = d.velH * 0.45 + instantVelH * 0.55;
      d.lastY = e.clientY;
      d.lastTs = now;

      const minH = DETENT_HEIGHTS[0];
      const maxH = DETENT_HEIGHTS[2];
      let nextH = d.baseH - dy;

      // Rubber-band overscroll past Peek and Full detents
      if (nextH < minH) {
        nextH = minH - (minH - nextH) * 0.24;
      } else if (nextH > maxH) {
        nextH = maxH + (nextH - maxH) * 0.2;
      }

      animRef.current.h = nextH;
      paintAll();
    },
    [paintAll]
  );

  const endSheetDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;

      releasePointer(e.currentTarget, e.pointerId);
      d.active = false;
      d.pointerId = -1;

      if (cancelled) {
        snapToDetent(detentRef.current, { announce: false, velH: 0 });
        return;
      }

      // Tap without drag cycles Peek -> Half -> Full -> Peek
      if (!d.moved) {
        const next = ((detentRef.current + 1) % 3) as DetentIndex;
        snapToDetent(next, { announce: true, velH: 0 });
        return;
      }

      // Fluid Interfaces velocity projection: fast flick skips straight across detents
      const projectedH = animRef.current.h + d.velH * 0.16;
      const target = nearestDetent(projectedH);
      snapToDetent(target, { announce: true, velH: d.velH * 0.65 });
    },
    [snapToDetent]
  );

  const isHalfOrFull = detent >= 1;
  const isFull = detent === 2;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      {/* Mini Pocket Viewport */}
      <div
        role="region"
        aria-label="Map place details with snap-detent bottom sheet"
        className="relative h-[192px] w-[228px] max-w-full overflow-hidden rounded-[22px] bg-[#0D0D0D]"
      >
        {/* Background Main Canvas (recedes & scales back cleanly as sheet expands) */}
        <div
          ref={bgLayerRef}
          className="absolute inset-0 origin-top overflow-hidden rounded-[22px] bg-[#191919] will-change-transform"
        >
          {/* Minimal pure-flat dark cartography grid */}
          <svg
            viewBox="0 0 228 192"
            fill="none"
            aria-hidden="true"
            className="h-full w-full"
          >
            {/* Quiet park / studio block */}
            <rect x="134" y="16" width="72" height="50" rx="10" fill="#1F2421" />
            <rect x="18" y="88" width="54" height="44" rx="8" fill="#202020" />
            {/* Clean road network */}
            <path
              d="M -10 56 L 238 42 M -10 112 L 238 104 M 78 -8 L 96 198 M 156 -8 L 146 198"
              stroke="#262626"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              d="M 16 14 L 220 90"
              stroke="#222222"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Crisp location pin in the exposed upper canvas */}
            <circle cx="114" cy="68" r="14" fill="#FAFAFA" fillOpacity="0.1" />
            <circle cx="114" cy="68" r="5" fill="#FAFAFA" />
          </svg>

          {/* Subtle location chip at top-left of map */}
          <div className="pointer-events-none absolute top-[12px] left-[12px] inline-flex items-center gap-[5px] rounded-full bg-[#242424]/95 px-[9px] py-[4px] text-[10.5px] font-medium tracking-[-0.01em] text-[#C8C8C8]">
            <MapPin className="h-[10.5px] w-[10.5px] text-[#FAFAFA]" strokeWidth={2.3} aria-hidden="true" />
            <span>SoMa District</span>
          </div>
        </div>

        {/* Clickable backdrop scrim when sheet is expanded */}
        <div
          ref={scrimRef}
          aria-hidden="true"
          onClick={(e) => {
            if (!interactive || detent === 0) return;
            e.stopPropagation();
            stopAutoDemo();
            snapToDetent(0, { announce: true });
          }}
          className={`absolute inset-0 bg-black opacity-0 ${
            interactive && detent > 0 ? "cursor-pointer" : "pointer-events-none"
          }`}
        />

        {/* 3-Detent Draggable Bottom Sheet (full 192px body positioned via translateY) */}
        <div
          ref={sheetRef}
          tabIndex={interactive ? 0 : -1}
          role="group"
          aria-label={`Place details sheet, ${DETENT_LABELS[detent]} height. Drag vertically or press Up and Down arrows to resize.`}
          onPointerDown={handleSheetPointerDown}
          onPointerMove={handleSheetPointerMove}
          onPointerUp={(e) => endSheetDrag(e, false)}
          onPointerCancel={(e) => endSheetDrag(e, true)}
          onKeyDown={(e) => {
            if (!interactive) return;
            if (e.key === "ArrowUp") {
              e.preventDefault();
              stopAutoDemo();
              snapToDetent(Math.min(2, detentRef.current + 1) as DetentIndex, {
                announce: true,
              });
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              stopAutoDemo();
              snapToDetent(Math.max(0, detentRef.current - 1) as DetentIndex, {
                announce: true,
              });
            }
          }}
          className={`absolute inset-x-0 top-0 h-[192px] rounded-t-[20px] bg-[#242424] px-[14px] pt-[8px] will-change-transform focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/75 ${
            interactive ? "cursor-grab touch-none active:cursor-grabbing" : "pointer-events-none"
          }`}
        >
          {/* Grab Handle Pill */}
          <div className="mb-[8px] flex justify-center">
            <span
              ref={handleBarRef}
              aria-hidden="true"
              className="block h-[3.5px] w-[30px] rounded-full bg-[#4E4E4E] transition-colors duration-150 will-change-transform"
            />
          </div>

          {/* Peek Layer (always visible across all 3 detents) */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-[13px] leading-[1.25] font-semibold tracking-[-0.015em] text-[#F5F5F5]">
                Sightglass Studio
              </div>
              <div className="mt-[2px] flex items-center gap-[5px] text-[10.5px] leading-none text-[#969696]">
                <span className="h-[5px] w-[5px] rounded-full bg-[#22C55E]" />
                <span>Open · Coffee &amp; Roastery</span>
              </div>
            </div>

            {/* Subtle detent step indicator */}
            <div className="flex shrink-0 items-center gap-[3.5px]" aria-hidden="true">
              {([0, 1, 2] as const).map((idx) => (
                <span
                  key={idx}
                  className={`h-[4px] rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none ${
                    detent === idx ? "w-[10px] bg-[#FAFAFA]" : "w-[4px] bg-[#4A4A4A]"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Half Layer (reveals smoothly between Peek -> Half) */}
          <div
            ref={halfSectionRef}
            aria-hidden={!isHalfOrFull}
            className="mt-[12px] grid grid-cols-3 gap-[6px] opacity-0 will-change-transform"
          >
            <button
              type="button"
              disabled={!interactive || !isHalfOrFull}
              tabIndex={interactive && isHalfOrFull ? 0 : -1}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                stopAutoDemo();
                snapToDetent(2, { announce: true });
              }}
              className={`flex h-[38px] flex-col items-center justify-center gap-[3px] rounded-[11px] bg-[#FAFAFA] text-[#141414] transition-transform duration-150 active:scale-[0.96] ${
                interactive && isHalfOrFull ? "cursor-pointer" : "pointer-events-none"
              }`}
            >
              <Navigation className="h-[12px] w-[12px]" strokeWidth={2.3} aria-hidden="true" />
              <span className="text-[10px] leading-none font-semibold">Route</span>
            </button>

            <button
              type="button"
              disabled={!interactive || !isHalfOrFull}
              tabIndex={interactive && isHalfOrFull ? 0 : -1}
              aria-pressed={saved}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                stopAutoDemo();
                setSaved((s) => {
                  const next = !s;
                  setLiveStatus(next ? "Saved place" : "Removed from saved");
                  return next;
                });
              }}
              className={`flex h-[38px] flex-col items-center justify-center gap-[3px] rounded-[11px] transition-colors duration-150 ${
                saved
                  ? "bg-[#383838] text-[#FAFAFA]"
                  : "bg-[#2E2E2E] text-[#D8D8D8] [@media(hover:hover)]:hover:bg-[#363636]"
              } ${interactive && isHalfOrFull ? "cursor-pointer" : "pointer-events-none"}`}
            >
              <Bookmark
                className={`h-[12px] w-[12px] ${saved ? "fill-current" : ""}`}
                strokeWidth={2.1}
                aria-hidden="true"
              />
              <span className="text-[10px] leading-none font-medium">
                {saved ? "Saved" : "Save"}
              </span>
            </button>

            <button
              type="button"
              disabled={!interactive || !isHalfOrFull}
              tabIndex={interactive && isHalfOrFull ? 0 : -1}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                stopAutoDemo();
                setLiveStatus("Share link copied");
              }}
              className={`flex h-[38px] flex-col items-center justify-center gap-[3px] rounded-[11px] bg-[#2E2E2E] text-[#D8D8D8] transition-colors duration-150 [@media(hover:hover)]:hover:bg-[#363636] ${
                interactive && isHalfOrFull ? "cursor-pointer" : "pointer-events-none"
              }`}
            >
              <Share2 className="h-[12px] w-[12px]" strokeWidth={2.1} aria-hidden="true" />
              <span className="text-[10px] leading-none font-medium">Share</span>
            </button>
          </div>

          {/* Full Layer (reveals smoothly between Half -> Full) */}
          <div
            ref={fullSectionRef}
            aria-hidden={!isFull}
            className="mt-[10px] flex flex-col gap-[6px] opacity-0 will-change-transform"
          >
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
        </div>

        <span role="status" aria-live="polite" className="sr-only">
          {liveStatus}
        </span>
      </div>
    </div>
  );
}
