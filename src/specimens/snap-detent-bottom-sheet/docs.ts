import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark Snap-Detent Bottom Sheet layout inside a rounded viewport supporting 3 magnetic height detents (Peek 54px / Half 116px / Full 174px inside a 192px viewport) with Apple Fluid Interfaces velocity projection (flicking cleanly skips across detents with continuous release velocity into a 2nd-order spring), rubber-band overscroll past both bounds, progressive content layer reveals synced to live sheet height, and native iOS-style background canvas depth recession (shrinking, dimming, and tightening corner radius behind the rising sheet). Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing mobile drawer/modal/sheet portal, scroll-locking behavior, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to mount this as a full-screen mobile viewport bottom sheet (using vh/dvh detents) or an embedded preview container, and (b) whether the sheet body needs internal scrolling once snapped to Full. Wait for my go-ahead.

1. Pure-Flat Viewport, Receding Background Canvas & 3-Layer Bottom Sheet (zero borders or drop shadows)
- Outer viewport container (w-[228px] h-[192px] rounded-[22px] bg-[#0D0D0D] overflow-hidden relative):
  - Background main canvas (bg-[#191919] rounded-[22px] origin-top): minimal dark cartography/map surface with a location pin and top-left badge; as sheet height rises past 92px toward 174px (recess 0..1), the canvas smoothly recedes in depth (scale 1 -> 0.912, translateY 0 -> 4.5px, opacity 1 -> 0.58, borderRadius 22 -> 17px) behind a clickable dark backdrop scrim (opacity 0 -> 0.34).
  - Bottom sheet (h-[192px] rounded-t-[20px] bg-[#242424] px-[14px] pt-[8px], positioned imperatively via translate3d(0, VIEWPORT_H - h, 0)):
    - Top centered grab handle (30×3.5px rounded-full bg-[#4E4E4E], subtly widens scaleX 1.14 while grabbed).
    - Peek header (always visible): place title (#F5F5F5), live open status (#969696 + #22C55E dot), and a 3-dot morphing detent indicator (active pill 10px #FAFAFA, inactive 4px #4A4A4A).
    - Half layer (3-column quick actions: Route #FAFAFA/#141414, toggleable Save, Share #2E2E2E) fades & glides up continuously across h = 68..104px.
    - Full layer (two pure-flat #2C2C2C info rows) fades & glides up continuously across h = 126..164px.

2. Velocity-Projected Snap Physics, Rubber-Band Bounds & Accessibility
- Single demand-driven rAF loop drives sheet height h with a 2nd-order damped spring (k=360, c=29, dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize all imperative transforms/opacity in useLayoutEffect with zero JSX inline style conflicts.
- Pointer gestures (pointer capture + touch-none):
  - Dragging below Peek (54px) applies 0.24x rubber-band damping; dragging above Full (174px) applies 0.20x damping.
  - On release: tapping without dragging cycles Peek -> Half -> Full -> Peek; dragging computes projectedH = h + velH * 0.16, snaps to the nearest detent, and injects clamp(velH * 0.65, -920, 920) directly into hVel for zero-seam inertia continuity.
  - Clicking the backdrop scrim dismisses cleanly back to Peek.
- Keyboard & a11y: ArrowUp / ArrowDown step between Peek / Half / Full when the sheet is focused, dedicated sr-only role="status" aria-live="polite" announces detent changes, and prefers-reduced-motion snaps cleanly without spring wobble.

3. Check
- Dragging smoothly moves the sheet with rubber-band bounds; quick upward/downward flicks project cleanly across detents; raising to Full visibly shrinks and dims the background map canvas in depth; Half and Full sections reveal continuously without jumps.`,
  code: `"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Bookmark, Clock, MapPin, Navigation, Share2, Wifi } from "lucide-react";

export type SheetDetent = 0 | 1 | 2;

export interface SnapDetentBottomSheetProps {
  defaultDetent?: SheetDetent;
  onDetentChange?: (detent: SheetDetent) => void;
  className?: string;
}

const VIEWPORT_H = 192;
const DETENT_HEIGHTS: readonly [number, number, number] = [54, 116, 174];
const DETENT_LABELS: readonly [string, string, string] = ["Peek", "Half", "Full"];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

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

function nearestDetent(projectedH: number): SheetDetent {
  let best: SheetDetent = 0;
  let bestDist = Infinity;
  for (let i = 0; i < DETENT_HEIGHTS.length; i++) {
    const d = Math.abs(projectedH - DETENT_HEIGHTS[i]);
    if (d < bestDist) {
      bestDist = d;
      best = i as SheetDetent;
    }
  }
  return best;
}

export function SnapDetentBottomSheet({
  defaultDetent = 0,
  onDetentChange,
  className = "",
}: SnapDetentBottomSheetProps) {
  const bgLayerRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const halfSectionRef = useRef<HTMLDivElement | null>(null);
  const fullSectionRef = useRef<HTMLDivElement | null>(null);
  const handleBarRef = useRef<HTMLSpanElement | null>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [detent, setDetent] = useState<SheetDetent>(defaultDetent);
  const [saved, setSaved] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const reducedRef = useRef(reducedMotion);
  const detentRef = useRef<SheetDetent>(detent);

  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startY: 0,
    baseH: DETENT_HEIGHTS[defaultDetent],
    lastY: 0,
    lastTs: 0,
    velH: 0,
    moved: false,
  });

  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    h: DETENT_HEIGHTS[defaultDetent],
    hVel: 0,
    targetH: DETENT_HEIGHTS[defaultDetent],
    dragging: false,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    detentRef.current = detent;
  }, [detent]);

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const h = a.h;

    if (sheetRef.current) {
      const y = VIEWPORT_H - h;
      sheetRef.current.style.transform = \`translate3d(0, \${y.toFixed(2)}px, 0)\`;
    }

    const recess = clamp((h - 92) / (DETENT_HEIGHTS[2] - 92), 0, 1.08);
    if (bgLayerRef.current) {
      const scale = 1 - recess * 0.088;
      const shiftY = recess * 4.5;
      const radius = 22 - Math.min(recess, 1) * 5;
      bgLayerRef.current.style.transform = \`translate3d(0, \${shiftY.toFixed(2)}px, 0) scale(\${scale.toFixed(4)})\`;
      bgLayerRef.current.style.opacity = clamp(1 - recess * 0.42, 0.45, 1).toFixed(3);
      bgLayerRef.current.style.borderRadius = \`\${radius.toFixed(1)}px\`;
    }

    if (scrimRef.current) {
      scrimRef.current.style.opacity = clamp(recess * 0.34, 0, 0.4).toFixed(3);
    }

    const halfProg = clamp((h - 68) / 36, 0, 1);
    if (halfSectionRef.current) {
      halfSectionRef.current.style.opacity = halfProg.toFixed(3);
      halfSectionRef.current.style.transform = \`translate3d(0, \${((1 - halfProg) * 8).toFixed(2)}px, 0)\`;
    }

    const fullProg = clamp((h - 126) / 38, 0, 1);
    if (fullSectionRef.current) {
      fullSectionRef.current.style.opacity = fullProg.toFixed(3);
      fullSectionRef.current.style.transform = \`translate3d(0, \${((1 - fullProg) * 10).toFixed(2)}px, 0)\`;
    }

    if (handleBarRef.current) {
      handleBarRef.current.style.transform = \`scaleX(\${(a.dragging ? 1.14 : 1).toFixed(3)})\`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = a.lastTime === 0 ? 1 / 60 : Math.min((now - a.lastTime) / 1000, 0.032);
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
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, []);

  const snapToDetent = useCallback(
    (next: SheetDetent, velH?: number) => {
      const a = animRef.current;
      a.dragging = false;
      a.targetH = DETENT_HEIGHTS[next];
      if (typeof velH === "number") {
        a.hVel = clamp(velH, -920, 920);
      }
      detentRef.current = next;
      setDetent(next);
      setLiveStatus(\`Sheet \${DETENT_LABELS[next]}\`);
      onDetentChange?.(next);
      kickLoop();
    },
    [kickLoop, onDetentChange]
  );

  const handleSheetPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer events
      }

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
    [paintAll]
  );

  const handleSheetPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;

      const dy = e.clientY - d.startY;
      if (Math.abs(dy) > 4) d.moved = true;

      const now = performance.now();
      const dtMs = Math.max(4, now - d.lastTs);
      const instantVelH = ((d.lastY - e.clientY) / dtMs) * 1000;
      d.velH = d.velH * 0.45 + instantVelH * 0.55;
      d.lastY = e.clientY;
      d.lastTs = now;

      const minH = DETENT_HEIGHTS[0];
      const maxH = DETENT_HEIGHTS[2];
      let nextH = d.baseH - dy;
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

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      d.active = false;
      d.pointerId = -1;

      if (cancelled) {
        snapToDetent(detentRef.current, 0);
        return;
      }

      if (!d.moved) {
        const next = ((detentRef.current + 1) % 3) as SheetDetent;
        snapToDetent(next, 0);
        return;
      }

      const projectedH = animRef.current.h + d.velH * 0.16;
      snapToDetent(nearestDetent(projectedH), d.velH * 0.65);
    },
    [snapToDetent]
  );

  const isHalfOrFull = detent >= 1;
  const isFull = detent === 2;

  return (
    <div
      role="region"
      aria-label="Map place details with snap-detent bottom sheet"
      className={\`relative h-[192px] w-[228px] max-w-full overflow-hidden rounded-[22px] bg-[#0D0D0D] select-none \${className}\`}
    >
      <div
        ref={bgLayerRef}
        className="absolute inset-0 origin-top overflow-hidden rounded-[22px] bg-[#191919] will-change-transform"
      >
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

        <div className="pointer-events-none absolute top-[12px] left-[12px] inline-flex items-center gap-[5px] rounded-full bg-[#242424]/95 px-[9px] py-[4px] text-[10.5px] font-medium tracking-[-0.01em] text-[#C8C8C8]">
          <MapPin className="h-[10.5px] w-[10.5px] text-[#FAFAFA]" strokeWidth={2.3} aria-hidden="true" />
          <span>SoMa District</span>
        </div>
      </div>

      <div
        ref={scrimRef}
        aria-hidden="true"
        onClick={() => {
          if (detent > 0) snapToDetent(0, 0);
        }}
        className={\`absolute inset-0 bg-black opacity-0 \${
          detent > 0 ? "cursor-pointer" : "pointer-events-none"
        }\`}
      />

      <div
        ref={sheetRef}
        tabIndex={0}
        role="group"
        aria-label={\`Place details sheet, \${DETENT_LABELS[detent]} height. Drag vertically or press Up and Down arrows to resize.\`}
        onPointerDown={handleSheetPointerDown}
        onPointerMove={handleSheetPointerMove}
        onPointerUp={(e) => endSheetDrag(e, false)}
        onPointerCancel={(e) => endSheetDrag(e, true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") {
            e.preventDefault();
            snapToDetent(Math.min(2, detentRef.current + 1) as SheetDetent, 0);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            snapToDetent(Math.max(0, detentRef.current - 1) as SheetDetent, 0);
          }
        }}
        className="absolute inset-x-0 top-0 h-[192px] cursor-grab touch-none rounded-t-[20px] bg-[#242424] px-[14px] pt-[8px] will-change-transform focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/75 active:cursor-grabbing"
      >
        <div className="mb-[8px] flex justify-center">
          <span
            ref={handleBarRef}
            aria-hidden="true"
            className="block h-[3.5px] w-[30px] rounded-full bg-[#4E4E4E] will-change-transform"
          />
        </div>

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

          <div className="flex shrink-0 items-center gap-[3.5px]" aria-hidden="true">
            {([0, 1, 2] as const).map((idx) => (
              <span
                key={idx}
                className={\`h-[4px] rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none \${
                  detent === idx ? "w-[10px] bg-[#FAFAFA]" : "w-[4px] bg-[#4A4A4A]"
                }\`}
              />
            ))}
          </div>
        </div>

        <div
          ref={halfSectionRef}
          aria-hidden={!isHalfOrFull}
          className="mt-[12px] grid grid-cols-3 gap-[6px] opacity-0 will-change-transform"
        >
          <button
            type="button"
            disabled={!isHalfOrFull}
            tabIndex={isHalfOrFull ? 0 : -1}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              snapToDetent(2, 0);
            }}
            className="flex h-[38px] cursor-pointer flex-col items-center justify-center gap-[3px] rounded-[11px] bg-[#FAFAFA] text-[#141414] transition-transform duration-150 active:scale-[0.96]"
          >
            <Navigation className="h-[12px] w-[12px]" strokeWidth={2.3} aria-hidden="true" />
            <span className="text-[10px] leading-none font-semibold">Route</span>
          </button>

          <button
            type="button"
            disabled={!isHalfOrFull}
            tabIndex={isHalfOrFull ? 0 : -1}
            aria-pressed={saved}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setSaved((s) => {
                const next = !s;
                setLiveStatus(next ? "Saved place" : "Removed from saved");
                return next;
              });
            }}
            className={\`flex h-[38px] cursor-pointer flex-col items-center justify-center gap-[3px] rounded-[11px] transition-colors duration-150 \${
              saved
                ? "bg-[#383838] text-[#FAFAFA]"
                : "bg-[#2E2E2E] text-[#D8D8D8] [@media(hover:hover)]:hover:bg-[#363636]"
            }\`}
          >
            <Bookmark
              className={\`h-[12px] w-[12px] \${saved ? "fill-current" : ""}\`}
              strokeWidth={2.1}
              aria-hidden="true"
            />
            <span className="text-[10px] leading-none font-medium">
              {saved ? "Saved" : "Save"}
            </span>
          </button>

          <button
            type="button"
            disabled={!isHalfOrFull}
            tabIndex={isHalfOrFull ? 0 : -1}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setLiveStatus("Share link copied");
            }}
            className="flex h-[38px] cursor-pointer flex-col items-center justify-center gap-[3px] rounded-[11px] bg-[#2E2E2E] text-[#D8D8D8] transition-colors duration-150 [@media(hover:hover)]:hover:bg-[#363636]"
          >
            <Share2 className="h-[12px] w-[12px]" strokeWidth={2.1} aria-hidden="true" />
            <span className="text-[10px] leading-none font-medium">Share</span>
          </button>
        </div>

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
  );
}
`,
};
