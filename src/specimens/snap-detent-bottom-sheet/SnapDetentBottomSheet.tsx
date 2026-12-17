"use client";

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
  detent?: SheetDetent;
  defaultDetent?: SheetDetent;
  onDetentChange?: (detent: SheetDetent) => void;
  disabled?: boolean;
  className?: string;
}

const VIEWPORT_H = 192;
const DETENT_HEIGHTS: readonly [number, number, number] = [54, 116, 174];
const DETENT_LABELS: readonly [string, string, string] = ["Peek", "Half", "Full"];

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function stepSpring(value: number, velocity: number, target: number, stiffness: number, damping: number, dt: number): [number, number] {
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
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
  detent: controlledDetent,
  defaultDetent = 0,
  onDetentChange,
  disabled = false,
  className = "",
}: SnapDetentBottomSheetProps) {
  const bgLayerRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const halfSectionRef = useRef<HTMLDivElement | null>(null);
  const fullSectionRef = useRef<HTMLDivElement | null>(null);
  const handleBarRef = useRef<HTMLSpanElement | null>(null);

  const [internalDetent, setInternalDetent] = useState<SheetDetent>(defaultDetent);
  const detent = controlledDetent !== undefined ? controlledDetent : internalDetent;

  const [saved, setSaved] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const detentRef = useRef<SheetDetent>(detent);
  const prevControlledRef = useRef(controlledDetent);
  const disabledRef = useRef(disabled);
  const prevDisabledRef = useRef(disabled);
  const onDetentChangeRef = useRef(onDetentChange);

  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startY: 0,
    baseH: DETENT_HEIGHTS[detent],
    lastY: 0,
    lastTs: 0,
    velH: 0,
    moved: false,
  });

  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    h: DETENT_HEIGHTS[detent],
    hVel: 0,
    targetH: DETENT_HEIGHTS[detent],
    dragging: false,
  });

  useEffect(() => {
    disabledRef.current = disabled;
    onDetentChangeRef.current = onDetentChange;
  }, [disabled, onDetentChange]);

  useEffect(() => {
    detentRef.current = detent;
  }, [detent]);

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const h = a.h;

    if (sheetRef.current) {
      const y = VIEWPORT_H - h;
      sheetRef.current.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
    }

    const recess = clamp((h - 92) / (DETENT_HEIGHTS[2] - 92), 0, 1.08);
    if (bgLayerRef.current) {
      const scale = 1 - recess * 0.088;
      const shiftY = recess * 4.5;
      const radius = 22 - Math.min(recess, 1) * 5;
      bgLayerRef.current.style.transform = `translate3d(0, ${shiftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      bgLayerRef.current.style.opacity = clamp(1 - recess * 0.42, 0.45, 1).toFixed(3);
      bgLayerRef.current.style.borderRadius = `${radius.toFixed(1)}px`;
    }

    if (scrimRef.current) scrimRef.current.style.opacity = clamp(recess * 0.34, 0, 0.4).toFixed(3);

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
      handleBarRef.current.style.transform = `scaleX(${a.dragging ? "1.140" : "1.000"})`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, a.lastTime);
      a.lastTime = now;

      if (isReducedMotion()) {
        if (!a.dragging) {
          a.h = a.targetH;
          a.hVel = 0;
        }
        paintAll();
        a.rafId = 0;
        return;
      }

      if (!a.dragging) {
        [a.h, a.hVel] = stepSpring(a.h, a.hVel, a.targetH, 360, 29, dt);
      }

      paintAll();

      const settled = !a.dragging && Math.abs(a.h - a.targetH) < 0.12 && Math.abs(a.hVel) < 0.6;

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
    (next: SheetDetent, options?: { announce?: boolean; velH?: number; notify?: boolean }) => {
      const a = animRef.current;
      a.dragging = false;
      a.targetH = DETENT_HEIGHTS[next];
      if (typeof options?.velH === "number") {
        a.hVel = clamp(options.velH, -920, 920);
      }
      detentRef.current = next;
      if (controlledDetent === undefined) setInternalDetent(next);
      if (options?.notify !== false) onDetentChangeRef.current?.(next);
      if (options?.announce) setLiveStatus(`Sheet ${DETENT_LABELS[next]}`);
      kickLoop();
    },
    [controlledDetent, kickLoop]
  );

  useEffect(() => {
    if (controlledDetent !== undefined && controlledDetent !== prevControlledRef.current) {
      prevControlledRef.current = controlledDetent;
      const a = animRef.current;
      if (!a.dragging) {
        a.targetH = DETENT_HEIGHTS[controlledDetent];
        detentRef.current = controlledDetent;
        kickLoop();
      }
    }
  }, [controlledDetent, kickLoop]);

  useEffect(() => {
    const wasDisabled = prevDisabledRef.current;
    prevDisabledRef.current = disabled;
    if (!wasDisabled && disabled) {
      dragRef.current.active = false;
      setLiveStatus("");
      setSaved(false);
      snapToDetent(defaultDetent, { announce: false, velH: 0, notify: false });
    }
  }, [disabled, defaultDetent, snapToDetent]);

  const handleSheetPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabledRef.current || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}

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

      if (nextH < minH) nextH = minH - (minH - nextH) * 0.24;
      else if (nextH > maxH) nextH = maxH + (nextH - maxH) * 0.2;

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
      } catch {}
      d.active = false;
      d.pointerId = -1;

      if (cancelled) {
        snapToDetent(detentRef.current, { announce: false, velH: 0, notify: false });
        return;
      }

      if (!d.moved) {
        const next = ((detentRef.current + 1) % 3) as SheetDetent;
        snapToDetent(next, { announce: true, velH: 0 });
        return;
      }

      const projectedH = animRef.current.h + d.velH * 0.16;
      const target = nearestDetent(projectedH);
      snapToDetent(target, { announce: true, velH: d.velH * 0.65 });
    },
    [snapToDetent]
  );

  const isHalfOrFull = detent >= 1;
  const isFull = detent === 2;

  return (
    <div
      role="region"
      aria-label="Map place details with snap-detent bottom sheet"
      className={`relative h-[192px] w-[228px] max-w-full overflow-hidden rounded-[22px] bg-[#0D0D0D] select-none ${className}`}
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
        onClick={(e) => {
          if (disabled || detent === 0) return;
          e.stopPropagation();
          snapToDetent(0, { announce: true });
        }}
        className={`absolute inset-0 bg-black opacity-0 ${
          !disabled && detent > 0 ? "cursor-pointer" : "pointer-events-none"
        }`}
      />

      <div
        ref={sheetRef}
        tabIndex={disabled ? -1 : 0}
        role="group"
        aria-label={`Place details sheet, ${DETENT_LABELS[detent]} height. Drag vertically or press Up and Down arrows to resize.`}
        onPointerDown={handleSheetPointerDown}
        onPointerMove={handleSheetPointerMove}
        onPointerUp={(e) => endSheetDrag(e, false)}
        onPointerCancel={(e) => endSheetDrag(e, true)}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "ArrowUp") {
            e.preventDefault();
            snapToDetent(Math.min(2, detentRef.current + 1) as SheetDetent, { announce: true });
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            snapToDetent(Math.max(0, detentRef.current - 1) as SheetDetent, { announce: true });
          }
        }}
        className={`absolute inset-x-0 top-0 h-[192px] rounded-t-[20px] bg-[#242424] px-[14px] pt-[8px] will-change-transform focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/75 ${
          disabled ? "pointer-events-none" : "cursor-grab touch-none active:cursor-grabbing"
        }`}
      >
        <div className="mb-[8px] flex justify-center">
          <span
            ref={handleBarRef}
            aria-hidden="true"
            className="block h-[3.5px] w-[30px] rounded-full bg-[#4E4E4E] transition-colors duration-150 will-change-transform"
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
                className={`h-[4px] rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none ${
                  detent === idx ? "w-[10px] bg-[#FAFAFA]" : "w-[4px] bg-[#4A4A4A]"
                }`}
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
                setLiveStatus(next ? "Saved place" : "Removed from saved");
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
              setLiveStatus("Share link copied");
            }}
            className={`flex h-[38px] flex-col items-center justify-center gap-[3px] rounded-[11px] bg-[#2E2E2E] text-[#D8D8D8] transition-colors duration-150 [@media(hover:hover)]:hover:bg-[#363636] ${
              !disabled && isHalfOrFull ? "cursor-pointer" : "pointer-events-none"
            }`}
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
