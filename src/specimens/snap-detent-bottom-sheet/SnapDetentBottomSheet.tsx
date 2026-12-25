"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type SheetDetent = 0 | 1 | 2;

export interface SheetSlotContext {
  detent: SheetDetent;
  isHalfOrFull: boolean;
  isFull: boolean;
  disabled: boolean;
  snapToDetent: (next: SheetDetent, options?: { announce?: boolean; velH?: number; notify?: boolean }) => void;
  announce: (message: string) => void;
}

export interface SnapDetentBottomSheetProps {
  detent?: SheetDetent;
  defaultDetent?: SheetDetent;
  onDetentChange?: (detent: SheetDetent) => void;
  backdrop?: React.ReactNode;
  backdropBadge?: React.ReactNode;
  header?: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  halfContent?: React.ReactNode | ((ctx: SheetSlotContext) => React.ReactNode);
  fullContent?: React.ReactNode | ((ctx: SheetSlotContext) => React.ReactNode);
  showIndicators?: boolean;
  recedeBackdrop?: boolean;
  ariaLabel?: string;
  sheetLabel?: string;
  disabled?: boolean;
  onReset?: () => void;
  className?: string;
}

const VIEWPORT_H = 192;
const DETENT_HEIGHTS: readonly [number, number, number] = [54, 116, 174];
const DETENT_LABELS: readonly [string, string, string] = ["Peek", "Half", "Full"];

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);
const isReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function stepSpring(v: number, vel: number, target: number, k: number, c: number, dt: number): [number, number] {
  const nextVel = vel + ((target - v) * k - vel * c) * dt;
  return [v + nextVel * dt, nextVel];
}

function nearestDetent(projectedH: number): SheetDetent {
  let best: SheetDetent = 0;
  let bestDist = Infinity;
  for (let i = 0; i < DETENT_HEIGHTS.length; i++) {
    const d = Math.abs(projectedH - DETENT_HEIGHTS[i]);
    if (d < bestDist) { bestDist = d; best = i as SheetDetent; }
  }
  return best;
}

export function SnapDetentBottomSheet({
  detent: controlledDetent,
  defaultDetent = 0,
  onDetentChange,
  backdrop,
  backdropBadge,
  header,
  title = "Details",
  subtitle,
  halfContent,
  fullContent,
  showIndicators = true,
  recedeBackdrop = false,
  ariaLabel = "Interactive bottom sheet",
  sheetLabel = "Details sheet",
  disabled = false,
  onReset,
  className = "",
}: SnapDetentBottomSheetProps) {
  const [internalDetent, setInternalDetent] = useState<SheetDetent>(defaultDetent);
  const detent = controlledDetent !== undefined ? controlledDetent : internalDetent;
  const [liveStatus, setLiveStatus] = useState("");

  const domRef = useRef({
    bgLayer: null as HTMLDivElement | null,
    scrim: null as HTMLDivElement | null,
    sheet: null as HTMLDivElement | null,
    halfSection: null as HTMLDivElement | null,
    fullSection: null as HTMLDivElement | null,
    handleBar: null as HTMLSpanElement | null,
  });

  const propsRef = useRef({ disabled, onDetentChange, onReset, recede: recedeBackdrop });
  const stateRef = useRef({
    detent,
    prevControlled: controlledDetent,
    prevDisabled: disabled,
    drag: { active: false, pointerId: -1, startY: 0, baseH: DETENT_HEIGHTS[detent], lastY: 0, lastTs: 0, velH: 0, moved: false },
    anim: { rafId: 0, lastTime: 0, h: DETENT_HEIGHTS[detent], hVel: 0, targetH: DETENT_HEIGHTS[detent], dragging: false },
  });

  useEffect(() => {
    propsRef.current = { disabled, onDetentChange, onReset, recede: recedeBackdrop };
  }, [disabled, onDetentChange, onReset, recedeBackdrop]);

  useEffect(() => { stateRef.current.detent = detent; }, [detent]);

  const paintAll = useCallback(() => {
    const a = stateRef.current.anim;
    const d = domRef.current;
    const h = a.h;
    const recede = propsRef.current.recede;

    if (d.sheet) d.sheet.style.transform = `translate(0, ${(VIEWPORT_H - h).toFixed(2)}px)`;

    const recess = clamp((h - 92) / (DETENT_HEIGHTS[2] - 92), 0, 1.08);
    if (d.bgLayer) {
      if (recede) {
        d.bgLayer.style.transform = `translate(0, ${(recess * 4.5).toFixed(2)}px) scale(${(1 - recess * 0.088).toFixed(4)})`;
        d.bgLayer.style.opacity = clamp(1 - recess * 0.42, 0.45, 1).toFixed(3);
        d.bgLayer.style.borderRadius = `${(22 - Math.min(recess, 1) * 5).toFixed(1)}px`;
      } else {
        d.bgLayer.style.transform = "translate(0, 0) scale(1)";
        d.bgLayer.style.opacity = "1";
        d.bgLayer.style.borderRadius = "22px";
      }
    }

    if (d.scrim) {
      d.scrim.style.opacity = recede
        ? clamp(recess * 0.34, 0, 0.4).toFixed(3)
        : (clamp((h - 64) / (DETENT_HEIGHTS[2] - 64), 0, 1) * 0.24).toFixed(3);
    }

    const halfProg = clamp((h - 68) / 36, 0, 1);
    if (d.halfSection) {
      d.halfSection.style.opacity = halfProg.toFixed(3);
      d.halfSection.style.transform = `translate(0, ${((1 - halfProg) * 8).toFixed(2)}px)`;
    }

    const fullProg = clamp((h - 126) / 38, 0, 1);
    if (d.fullSection) {
      d.fullSection.style.opacity = fullProg.toFixed(3);
      d.fullSection.style.transform = `translate(0, ${((1 - fullProg) * 10).toFixed(2)}px)`;
    }

    if (d.handleBar) d.handleBar.style.transform = `scaleX(${a.dragging ? "1.140" : "1.000"})`;
  }, []);

  useEffect(() => { propsRef.current.recede = recedeBackdrop; paintAll(); }, [recedeBackdrop, paintAll]);

  const kickLoop = useCallback(() => {
    const a = stateRef.current.anim;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, a.lastTime);
      a.lastTime = now;
      if (isReducedMotion()) {
        if (!a.dragging) { a.h = a.targetH; a.hVel = 0; }
        paintAll();
        a.rafId = 0;
        return;
      }
      if (!a.dragging) [a.h, a.hVel] = stepSpring(a.h, a.hVel, a.targetH, 360, 29, dt);
      paintAll();

      if (!a.dragging && Math.abs(a.h - a.targetH) < 0.12 && Math.abs(a.hVel) < 0.6) {
        a.h = a.targetH; a.hVel = 0; paintAll(); a.rafId = 0;
        return;
      }
      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useLayoutEffect(() => { paintAll(); }, [paintAll]);

  useEffect(() => {
    const a = stateRef.current.anim;
    return () => { if (a.rafId !== 0) { window.cancelAnimationFrame(a.rafId); a.rafId = 0; } };
  }, []);

  const snapToDetent = useCallback((next: SheetDetent, options?: { announce?: boolean; velH?: number; notify?: boolean }) => {
    const a = stateRef.current.anim;
    a.dragging = false;
    a.targetH = DETENT_HEIGHTS[next];
    if (typeof options?.velH === "number") a.hVel = clamp(options.velH, -920, 920);
    stateRef.current.detent = next;
    if (controlledDetent === undefined) setInternalDetent(next);
    if (options?.notify !== false) propsRef.current.onDetentChange?.(next);
    if (options?.announce) setLiveStatus(`Sheet ${DETENT_LABELS[next]}`);
    kickLoop();
  }, [controlledDetent, kickLoop]);

  useEffect(() => {
    if (controlledDetent !== undefined && controlledDetent !== stateRef.current.prevControlled) {
      stateRef.current.prevControlled = controlledDetent;
      const a = stateRef.current.anim;
      if (!a.dragging) { a.targetH = DETENT_HEIGHTS[controlledDetent]; stateRef.current.detent = controlledDetent; kickLoop(); }
    }
  }, [controlledDetent, kickLoop]);

  useEffect(() => {
    const wasDisabled = stateRef.current.prevDisabled;
    stateRef.current.prevDisabled = disabled;
    if (!wasDisabled && disabled) {
      stateRef.current.drag.active = false;
      setLiveStatus("");
      propsRef.current.onReset?.();
      snapToDetent(defaultDetent, { announce: false, velH: 0, notify: false });
    }
  }, [disabled, defaultDetent, snapToDetent]);

  const handleSheetPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (propsRef.current.disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.stopPropagation();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    const a = stateRef.current.anim;
    a.dragging = true; a.hVel = 0;
    stateRef.current.drag = {
      active: true, pointerId: e.pointerId, startY: e.clientY, baseH: a.h,
      lastY: e.clientY, lastTs: performance.now(), velH: 0, moved: false,
    };
    paintAll();
  }, [paintAll]);

  const handleSheetPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = stateRef.current.drag;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dy = e.clientY - d.startY;
    if (Math.abs(dy) > 4) d.moved = true;

    const now = performance.now();
    d.velH = d.velH * 0.45 + (((d.lastY - e.clientY) / Math.max(4, now - d.lastTs)) * 1000) * 0.55;
    d.lastY = e.clientY; d.lastTs = now;

    let nextH = d.baseH - dy;
    if (nextH < DETENT_HEIGHTS[0]) nextH = DETENT_HEIGHTS[0] - (DETENT_HEIGHTS[0] - nextH) * 0.24;
    else if (nextH > DETENT_HEIGHTS[2]) nextH = DETENT_HEIGHTS[2] + (nextH - DETENT_HEIGHTS[2]) * 0.2;
    stateRef.current.anim.h = nextH;
    paintAll();
  }, [paintAll]);

  const endSheetDrag = useCallback((e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = stateRef.current.drag;
    if (!d.active || d.pointerId !== e.pointerId) return;
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    d.active = false; d.pointerId = -1;

    if (cancelled) { snapToDetent(stateRef.current.detent, { announce: false, velH: 0, notify: false }); return; }
    if (!d.moved) { snapToDetent(((stateRef.current.detent + 1) % 3) as SheetDetent, { announce: true, velH: 0 }); return; }
    snapToDetent(nearestDetent(stateRef.current.anim.h + d.velH * 0.16), { announce: true, velH: d.velH * 0.65 });
  }, [snapToDetent]);

  const isHalfOrFull = detent >= 1;
  const isFull = detent === 2;
  const slotCtx: SheetSlotContext = { detent, isHalfOrFull, isFull, disabled, snapToDetent, announce: setLiveStatus };
  const renderedHalf = typeof halfContent === "function" ? halfContent(slotCtx) : halfContent;
  const renderedFull = typeof fullContent === "function" ? fullContent(slotCtx) : fullContent;

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      className={`relative h-[192px] w-[228px] max-w-full overflow-hidden rounded-[22px] bg-[#EFEFEF] ring-1 ring-black/[0.06] select-none dark:bg-[#0D0D0D] dark:ring-0 ${className}`}
    >
      <div ref={(el) => { domRef.current.bgLayer = el; }} className="absolute inset-0 origin-top overflow-hidden rounded-[22px] bg-[#E8E8E8] dark:bg-[#191919]">
        {backdrop}
        {backdropBadge ? <div className="pointer-events-none absolute top-[12px] left-[12px]">{backdropBadge}</div> : null}
      </div>

      <div
        ref={(el) => { domRef.current.scrim = el; }}
        aria-hidden="true"
        onClick={(e) => { if (!disabled && detent > 0) { e.stopPropagation(); snapToDetent(0, { announce: true }); } }}
        className={`absolute inset-0 bg-black opacity-0 ${!disabled && detent > 0 ? "cursor-pointer" : "pointer-events-none"}`}
      />

      <div
        ref={(el) => { domRef.current.sheet = el; }}
        tabIndex={disabled ? -1 : 0}
        role="group"
        aria-label={`${sheetLabel}, ${DETENT_LABELS[detent]} height. Drag vertically or press Up and Down arrows to resize.`}
        onPointerDown={handleSheetPointerDown}
        onPointerMove={handleSheetPointerMove}
        onPointerUp={(e) => endSheetDrag(e, false)}
        onPointerCancel={(e) => endSheetDrag(e, true)}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "ArrowUp") { e.preventDefault(); snapToDetent(Math.min(2, stateRef.current.detent + 1) as SheetDetent, { announce: true }); }
          else if (e.key === "ArrowDown") { e.preventDefault(); snapToDetent(Math.max(0, stateRef.current.detent - 1) as SheetDetent, { announce: true }); }
        }}
        className={`absolute inset-x-0 top-0 h-[192px] rounded-t-[20px] bg-[#FFFFFF] px-[14px] pt-[8px] ring-1 ring-black/[0.06] shadow-[0_-4px_16px_-2px_rgba(0,0,0,0.08)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black/35 dark:bg-[#242424] dark:shadow-none dark:ring-0 dark:focus-visible:outline-white/75 ${
          disabled ? "pointer-events-none" : "cursor-grab touch-none active:cursor-grabbing"
        }`}
      >
        <div className="mb-[8px] flex justify-center">
          <span ref={(el) => { domRef.current.handleBar = el; }} aria-hidden="true" className="block h-[3.5px] w-[30px] rounded-full bg-[#D0D0D0] transition-colors duration-150 dark:bg-[#4E4E4E]" />
        </div>

        <div className="flex items-center justify-between gap-2">
          {header ?? (
            <div className="min-w-0">
              <div className="truncate text-[13px] leading-[1.25] font-semibold tracking-[-0.015em] text-[#141414] dark:text-[#F5F5F5]">{title}</div>
              {subtitle ? <div className="mt-[2px] flex items-center gap-[5px] text-[10.5px] leading-none text-[#666666] dark:text-[#969696]">{subtitle}</div> : null}
            </div>
          )}

          {showIndicators ? (
            <div className="flex shrink-0 items-center gap-[3.5px]" aria-hidden="true">
              {([0, 1, 2] as const).map((idx) => (
                <span
                  key={idx}
                  className={`h-[4px] rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none ${
                    detent === idx ? "w-[10px] bg-[#141414] dark:bg-[#FAFAFA]" : "w-[4px] bg-[#CCCCCC] dark:bg-[#4A4A4A]"
                  }`}
                />
              ))}
            </div>
          ) : null}
        </div>

        <div ref={(el) => { domRef.current.halfSection = el; }} aria-hidden={!isHalfOrFull} className={`mt-[12px] opacity-0 ${!disabled && isHalfOrFull ? "" : "pointer-events-none"}`}>
          {renderedHalf}
        </div>

        <div ref={(el) => { domRef.current.fullSection = el; }} aria-hidden={!isFull} className={`mt-[10px] opacity-0 ${!disabled && isFull ? "" : "pointer-events-none"}`}>
          {renderedFull}
        </div>
      </div>

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
