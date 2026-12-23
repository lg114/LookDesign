"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export type SheetDetent = 0 | 1 | 2;

export interface SheetSlotContext {
  detent: SheetDetent;
  isHalfOrFull: boolean;
  isFull: boolean;
  disabled: boolean;
  snapToDetent: (
    next: SheetDetent,
    options?: { announce?: boolean; velH?: number; notify?: boolean }
  ) => void;
  announce: (message: string) => void;
}

export interface SnapDetentBottomSheetProps {
  /** Controlled active detent (`0` Peek · `1` Half · `2` Full). */
  detent?: SheetDetent;
  /** Initial uncontrolled detent (default `0`). */
  defaultDetent?: SheetDetent;
  onDetentChange?: (detent: SheetDetent) => void;
  /** Background viewport canvas behind the sheet; recedes in depth as the sheet rises. */
  backdrop?: React.ReactNode;
  /** Optional floating badge rendered top-left inside the receding background layer. */
  backdropBadge?: React.ReactNode;
  /** Optional custom Peek header node replacing the default title/subtitle block. */
  header?: React.ReactNode;
  /** Title shown in the default Peek header when `header` is omitted. */
  title?: React.ReactNode;
  /** Subtitle shown under `title` in the default Peek header when `header` is omitted. */
  subtitle?: React.ReactNode;
  /** Content progressively revealed across the Half detent (`h = 68..104px`). */
  halfContent?: React.ReactNode | ((ctx: SheetSlotContext) => React.ReactNode);
  /** Content progressively revealed across the Full detent (`h = 126..164px`). */
  fullContent?: React.ReactNode | ((ctx: SheetSlotContext) => React.ReactNode);
  /** Show the 3-dot detent indicator in the Peek header (default `true`). */
  showIndicators?: boolean;
  /** Recede (scale + round + dim) the background layer like an iOS modal sheet (default `false`: flat full-bleed backdrop with soft scrim only). */
  recedeBackdrop?: boolean;
  /** Accessible label for the outer viewport region. */
  ariaLabel?: string;
  /** Accessible label prefix for the draggable sheet surface. */
  sheetLabel?: string;
  disabled?: boolean;
  /** Invoked when the sheet resets on transition to `disabled`. */
  onReset?: () => void;
  className?: string;
}

const VIEWPORT_H = 192;
const DETENT_HEIGHTS: readonly [number, number, number] = [54, 116, 174];
const DETENT_LABELS: readonly [string, string, string] = ["Peek", "Half", "Full"];

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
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
  const bgLayerRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const halfSectionRef = useRef<HTMLDivElement | null>(null);
  const fullSectionRef = useRef<HTMLDivElement | null>(null);
  const handleBarRef = useRef<HTMLSpanElement | null>(null);

  const [internalDetent, setInternalDetent] = useState<SheetDetent>(defaultDetent);
  const detent = controlledDetent !== undefined ? controlledDetent : internalDetent;

  const [liveStatus, setLiveStatus] = useState("");

  const detentRef = useRef<SheetDetent>(detent);
  const recedeRef = useRef(recedeBackdrop);
  const prevControlledRef = useRef(controlledDetent);
  const disabledRef = useRef(disabled);
  const prevDisabledRef = useRef(disabled);
  const onDetentChangeRef = useRef(onDetentChange);
  const onResetRef = useRef(onReset);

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
    onResetRef.current = onReset;
  }, [disabled, onDetentChange, onReset]);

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
      sheetRef.current.style.transform = `translate(0, ${y.toFixed(2)}px)`;
    }

    if (bgLayerRef.current) {
      if (recedeRef.current) {
        const recess = clamp((h - 92) / (DETENT_HEIGHTS[2] - 92), 0, 1.08);
        const scale = 1 - recess * 0.088;
        const shiftY = recess * 4.5;
        const radius = 22 - Math.min(recess, 1) * 5;
        bgLayerRef.current.style.transform = `translate(0, ${shiftY.toFixed(2)}px) scale(${scale.toFixed(4)})`;
        bgLayerRef.current.style.opacity = clamp(1 - recess * 0.42, 0.45, 1).toFixed(3);
        bgLayerRef.current.style.borderRadius = `${radius.toFixed(1)}px`;
      } else {
        bgLayerRef.current.style.transform = "translate(0, 0) scale(1)";
        bgLayerRef.current.style.opacity = "1";
        bgLayerRef.current.style.borderRadius = "22px";
      }
    }

    if (scrimRef.current) {
      if (recedeRef.current) {
        const recess = clamp((h - 92) / (DETENT_HEIGHTS[2] - 92), 0, 1.08);
        scrimRef.current.style.opacity = clamp(recess * 0.34, 0, 0.4).toFixed(3);
      } else {
        const dim = clamp((h - 64) / (DETENT_HEIGHTS[2] - 64), 0, 1);
        scrimRef.current.style.opacity = (dim * 0.24).toFixed(3);
      }
    }

    const halfProg = clamp((h - 68) / 36, 0, 1);
    if (halfSectionRef.current) {
      halfSectionRef.current.style.opacity = halfProg.toFixed(3);
      halfSectionRef.current.style.transform = `translate(0, ${((1 - halfProg) * 8).toFixed(2)}px)`;
    }

    const fullProg = clamp((h - 126) / 38, 0, 1);
    if (fullSectionRef.current) {
      fullSectionRef.current.style.opacity = fullProg.toFixed(3);
      fullSectionRef.current.style.transform = `translate(0, ${((1 - fullProg) * 10).toFixed(2)}px)`;
    }

    if (handleBarRef.current) {
      handleBarRef.current.style.transform = `scaleX(${a.dragging ? "1.140" : "1.000"})`;
    }
  }, []);

  useEffect(() => {
    recedeRef.current = recedeBackdrop;
    paintAll();
  }, [recedeBackdrop, paintAll]);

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
      onResetRef.current?.();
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

  const slotCtx: SheetSlotContext = {
    detent,
    isHalfOrFull,
    isFull,
    disabled,
    snapToDetent,
    announce: setLiveStatus,
  };

  const renderedHalf =
    typeof halfContent === "function" ? halfContent(slotCtx) : halfContent;
  const renderedFull =
    typeof fullContent === "function" ? fullContent(slotCtx) : fullContent;

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      className={`relative h-[192px] w-[228px] max-w-full overflow-hidden rounded-[22px] bg-[#EFEFEF] ring-1 ring-black/[0.06] select-none dark:bg-[#0D0D0D] dark:ring-0 ${className}`}
    >
      <div
        ref={bgLayerRef}
        className="absolute inset-0 origin-top overflow-hidden rounded-[22px] bg-[#E8E8E8] dark:bg-[#191919]"
      >
        {backdrop}

        {backdropBadge ? (
          <div className="pointer-events-none absolute top-[12px] left-[12px]">
            {backdropBadge}
          </div>
        ) : null}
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
        aria-label={`${sheetLabel}, ${DETENT_LABELS[detent]} height. Drag vertically or press Up and Down arrows to resize.`}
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
        className={`absolute inset-x-0 top-0 h-[192px] rounded-t-[20px] bg-[#FFFFFF] px-[14px] pt-[8px] ring-1 ring-black/[0.06] shadow-[0_-4px_16px_-2px_rgba(0,0,0,0.08)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black/35 dark:bg-[#242424] dark:shadow-none dark:ring-0 dark:focus-visible:outline-white/75 ${
          disabled ? "pointer-events-none" : "cursor-grab touch-none active:cursor-grabbing"
        }`}
      >
        <div className="mb-[8px] flex justify-center">
          <span
            ref={handleBarRef}
            aria-hidden="true"
            className="block h-[3.5px] w-[30px] rounded-full bg-[#D0D0D0] transition-colors duration-150 dark:bg-[#4E4E4E]"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          {header ?? (
            <div className="min-w-0">
              <div className="truncate text-[13px] leading-[1.25] font-semibold tracking-[-0.015em] text-[#141414] dark:text-[#F5F5F5]">
                {title}
              </div>
              {subtitle ? (
                <div className="mt-[2px] flex items-center gap-[5px] text-[10.5px] leading-none text-[#666666] dark:text-[#969696]">
                  {subtitle}
                </div>
              ) : null}
            </div>
          )}

          {showIndicators ? (
            <div className="flex shrink-0 items-center gap-[3.5px]" aria-hidden="true">
              {([0, 1, 2] as const).map((idx) => (
                <span
                  key={idx}
                  className={`h-[4px] rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none ${
                    detent === idx
                      ? "w-[10px] bg-[#141414] dark:bg-[#FAFAFA]"
                      : "w-[4px] bg-[#CCCCCC] dark:bg-[#4A4A4A]"
                  }`}
                />
              ))}
            </div>
          ) : null}
        </div>

        <div
          ref={halfSectionRef}
          aria-hidden={!isHalfOrFull}
          className={`mt-[12px] opacity-0 ${
            !disabled && isHalfOrFull ? "" : "pointer-events-none"
          }`}
        >
          {renderedHalf}
        </div>

        <div
          ref={fullSectionRef}
          aria-hidden={!isFull}
          className={`mt-[10px] opacity-0 ${
            !disabled && isFull ? "" : "pointer-events-none"
          }`}
        >
          {renderedFull}
        </div>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
