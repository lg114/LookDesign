"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { capturePointer, clamp, releasePointer, springDamp, stepDt } from "@/lib/motion";

const MONTH_LABEL = "Feb 2026";
const MONTH_SHORT = "Feb";
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"] as const;
const DAYS_COUNT = 28; // Feb 2026: Sun Feb 1 -> Sat Feb 28 (exact 4×7 matrix)
const COLS = 7;
const ROWS = 4;

const CAL_W = 248;
const CAL_H = 192;
const CELL_W = 32;
const CELL_H = 28;
const ROW_GAP = 3;
const ROW_STEP = CELL_H + ROW_GAP; // 31
const CAP_SIZE = 28;
const CAP_OFFSET_X = (CELL_W - CAP_SIZE) / 2; // 2

const INITIAL_START = 9;
const INITIAL_END = 14;

const CAP_K = 440;
const CAP_DAMP = springDamp(CAP_K, 0.8);
const SCALE_K = 480;
const SCALE_DAMP = springDamp(SCALE_K, 0.72);

function dayToCoords(day: number) {
  const idx = clamp(day - 1, 0, DAYS_COUNT - 1);
  const col = idx % COLS;
  const row = Math.floor(idx / COLS);
  return {
    x: col * CELL_W + CAP_OFFSET_X,
    y: row * ROW_STEP,
  };
}

function formatRangeSummary(start: number, end: number): string {
  const count = end - start + 1;
  if (start === end) return `${MONTH_SHORT} ${start} · 1d`;
  return `${MONTH_SHORT} ${start} – ${end} · ${count}d`;
}

interface CapSpring {
  x: number;
  vx: number;
  tx: number;
  y: number;
  vy: number;
  ty: number;
  scale: number;
  vs: number;
  ts: number;
}

function makeCap(day: number): CapSpring {
  const { x, y } = dayToCoords(day);
  return { x, vx: 0, tx: x, y, vy: 0, ty: y, scale: 1, vs: 0, ts: 1 };
}

export function DragScrubDateRange({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  const [rangeStart, setRangeStart] = useState(INITIAL_START);
  const [rangeEnd, setRangeEnd] = useState(INITIAL_END);
  const [pickingAnchor, setPickingAnchor] = useState<number | null>(null);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [focusedDay, setFocusedDay] = useState(INITIAL_START);
  const [stageScale, setStageScale] = useState(1);
  const [liveMessage, setLiveMessage] = useState("");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const startCapRef = useRef<HTMLSpanElement | null>(null);
  const endCapRef = useRef<HTMLSpanElement | null>(null);
  const dayBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const rangeRef = useRef({ start: INITIAL_START, end: INITIAL_END });
  const reducedRef = useRef(reducedMotion);
  const wakeRef = useRef<() => void>(() => {});
  const suppressClickRef = useRef(false);

  const dragRef = useRef<{
    tracking: boolean;
    dragging: boolean;
    pointerId: number;
    anchorDay: number;
    originDay: number;
    startX: number;
    startY: number;
    activeCap: "start" | "end";
  }>({
    tracking: false,
    dragging: false,
    pointerId: -1,
    anchorDay: INITIAL_START,
    originDay: INITIAL_START,
    startX: 0,
    startY: 0,
    activeCap: "end",
  });

  const startCap = useRef<CapSpring>(makeCap(INITIAL_START));
  const endCap = useRef<CapSpring>(makeCap(INITIAL_END));

  // Proportional scaling fallback for ultra-narrow or short containers; stays crisp 1:1 normally
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width <= 0) return;
      const wRatio = rect.width / CAL_W;
      const hRatio = rect.height > 0 ? rect.height / CAL_H : 1;
      const next = Math.round(clamp(Math.min(1, wRatio, hRatio), 0.7, 1) * 1000) / 1000;
      setStageScale((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paintCaps = useCallback(() => {
    const s = startCap.current;
    const e = endCap.current;
    const single = rangeRef.current.start === rangeRef.current.end;

    if (startCapRef.current) {
      startCapRef.current.style.transform = `translate3d(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px, 0) scale(${s.scale.toFixed(4)})`;
    }
    if (endCapRef.current) {
      endCapRef.current.style.transform = `translate3d(${e.x.toFixed(2)}px, ${e.y.toFixed(2)}px, 0) scale(${e.scale.toFixed(4)})`;
      endCapRef.current.style.opacity = single ? "0" : "1";
    }
  }, []);

  const snapCaps = useCallback(() => {
    for (const c of [startCap.current, endCap.current]) {
      c.x = c.tx;
      c.vx = 0;
      c.y = c.ty;
      c.vy = 0;
      c.scale = c.ts;
      c.vs = 0;
    }
    paintCaps();
  }, [paintCaps]);

  // Initialize floating endpoint caps imperatively before first paint
  useLayoutEffect(() => {
    paintCaps();
  }, [paintCaps]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and settle springs immediately when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      snapCaps();
    }
  }, [reducedMotion, snapCaps]);

  // Reset active drag, hover preview, and manual announcements whenever interactivity turns off
  useEffect(() => {
    if (!interactive) {
      const d = dragRef.current;
      if (d.tracking || d.dragging) {
        if (d.dragging && gridRef.current) {
          releasePointer(gridRef.current, d.pointerId);
        }
        d.tracking = false;
        d.dragging = false;
        d.pointerId = -1;
      }
      suppressClickRef.current = false;
      setHoveredDay(null);
      setPickingAnchor(null);
      setLiveMessage("");
      startCap.current.ts = 1;
      endCap.current.ts = 1;
      if (reducedRef.current) snapCaps();
      else wakeRef.current();
    }
  }, [interactive, snapCaps]);

  // Sync cap spring targets whenever range endpoints change
  useEffect(() => {
    rangeRef.current = { start: rangeStart, end: rangeEnd };
    const sc = dayToCoords(rangeStart);
    const ec = dayToCoords(rangeEnd);
    startCap.current.tx = sc.x;
    startCap.current.ty = sc.y;
    endCap.current.tx = ec.x;
    endCap.current.ty = ec.y;

    if (reducedMotion) {
      snapCaps();
      return;
    }
    wakeRef.current();
  }, [rangeStart, rangeEnd, reducedMotion, snapCaps]);

  // Demand-driven 2nd-order rAF loop for smooth endpoint cap gliding & tactile press bounce
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;

      if (reducedRef.current) {
        snapCaps();
        lastTs = 0;
        return;
      }

      let active = false;
      for (const c of [startCap.current, endCap.current]) {
        c.vx += ((c.tx - c.x) * CAP_K - c.vx * CAP_DAMP) * dt;
        c.x += c.vx * dt;
        if (Math.abs(c.tx - c.x) < 0.08 && Math.abs(c.vx) < 0.4) {
          c.x = c.tx;
          c.vx = 0;
        } else {
          active = true;
        }

        c.vy += ((c.ty - c.y) * CAP_K - c.vy * CAP_DAMP) * dt;
        c.y += c.vy * dt;
        if (Math.abs(c.ty - c.y) < 0.08 && Math.abs(c.vy) < 0.4) {
          c.y = c.ty;
          c.vy = 0;
        } else {
          active = true;
        }

        c.vs += ((c.ts - c.scale) * SCALE_K - c.vs * SCALE_DAMP) * dt;
        c.scale += c.vs * dt;
        if (Math.abs(c.ts - c.scale) < 0.001 && Math.abs(c.vs) < 0.01) {
          c.scale = c.ts;
          c.vs = 0;
        } else {
          active = true;
        }
      }

      paintCaps();
      if (active) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [paintCaps, snapCaps]);

  // Autonomous gallery choreography: showcase edge stretch across week wrap + fresh range scrub
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setPickingAnchor(null);
        setRangeStart(INITIAL_START);
        setRangeEnd(INITIAL_END);
      }
      return;
    }

    const keyframes: readonly [number, number][] = [
      [9, 17], // stretch end across Saturday -> Sunday wrap
      [11, 17], // pull start inward
      [4, 11], // jump to earlier week scrub
      [9, 14], // return to resting span
    ];
    let step = 0;
    let timerId: number | null = null;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        const [s, e] = keyframes[step % keyframes.length];
        setRangeStart(s);
        setRangeEnd(e);
        step += 1;
        schedule(1650);
      }, delayMs);
    };

    schedule(680);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  const pointToDay = useCallback((clientX: number, clientY: number): number | null => {
    const grid = gridRef.current;
    if (!grid) return null;
    const rect = grid.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const normX = clamp((clientX - rect.left) / rect.width, 0, 0.9999);
    const normY = clamp((clientY - rect.top) / rect.height, 0, 0.9999);
    const col = Math.floor(normX * COLS);
    const row = Math.floor(normY * ROWS);
    return clamp(row * COLS + col + 1, 1, DAYS_COUNT);
  }, []);

  const announceRange = useCallback((start: number, end: number) => {
    const days = end - start + 1;
    setLiveMessage(
      start === end
        ? `Selected ${MONTH_SHORT} ${start}, 1 day`
        : `Selected ${MONTH_SHORT} ${start} to ${MONTH_SHORT} ${end}, ${days} days`
    );
  }, []);

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = dragRef.current;
    if (!d.tracking || d.pointerId !== e.pointerId) return;

    const wasDragging = d.dragging;
    d.tracking = false;
    d.dragging = false;
    d.pointerId = -1;
    releasePointer(e.currentTarget, e.pointerId);

    startCap.current.ts = 1;
    endCap.current.ts = 1;
    if (!reducedRef.current) {
      if (d.activeCap === "start") startCap.current.vs = 0.85;
      else endCap.current.vs = 0.85;
      wakeRef.current();
    } else {
      snapCaps();
    }

    if (wasDragging && !cancelled) {
      suppressClickRef.current = true;
      requestAnimationFrame(() => {
        suppressClickRef.current = false;
      });
      announceRange(rangeRef.current.start, rangeRef.current.end);
    }
  };

  // Compute live preview range when user clicked a first day and is hovering to pick the second
  const previewStart =
    pickingAnchor !== null && hoveredDay !== null
      ? Math.min(pickingAnchor, hoveredDay)
      : rangeStart;
  const previewEnd =
    pickingAnchor !== null && hoveredDay !== null
      ? Math.max(pickingAnchor, hoveredDay)
      : rangeEnd;

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-3 py-2 select-none"
    >
      <div
        className="relative shrink-0"
        style={{
          width: `${(CAL_W * stageScale).toFixed(2)}px`,
          height: `${(CAL_H * stageScale).toFixed(2)}px`,
        }}
      >
        <div
          data-testid="drag-scrub-date-range"
          data-start={rangeStart}
          data-end={rangeEnd}
          className="flex h-[192px] w-[248px] flex-col rounded-[16px] bg-[#1C1C1C] px-[12px] py-[10px]"
          style={
            stageScale < 1
              ? {
                  transform: `scale(${stageScale.toFixed(4)})`,
                  transformOrigin: "top left",
                }
              : undefined
          }
        >
          {/* Top bar: Month + live range badge */}
          <div className="mb-[6px] flex h-[26px] items-center justify-between gap-2 px-0.5">
            <span className="text-[12px] leading-none font-semibold tracking-[-0.015em] text-[#F2F2F2]">
              {MONTH_LABEL}
            </span>
            <span
              data-testid="date-range-summary"
              className="inline-flex h-[22px] items-center rounded-[7px] bg-[#262626] px-2 text-[10.5px] leading-none font-medium text-[#D8D8D8] tabular-nums"
            >
              {formatRangeSummary(previewStart, previewEnd)}
            </span>
          </div>

          {/* Weekday header */}
          <div
            aria-hidden="true"
            className="mb-[3px] grid h-[16px] grid-cols-7 text-center text-[10px] leading-[16px] font-medium text-[#858585]"
          >
            {WEEKDAYS.map((day, idx) => (
              <span key={idx}>{day}</span>
            ))}
          </div>

          {/* Interactive 4×7 date grid supporting both click-click and drag-scrub / edge-stretch */}
          <div
            ref={gridRef}
            role="grid"
            aria-label={`${MONTH_LABEL} date range`}
            onPointerLeave={(e) => {
              if (e.pointerType !== "touch") setHoveredDay(null);
            }}
            onPointerDown={(e) => {
              if (!interactive || (e.pointerType === "mouse" && e.button !== 0)) return;
              const hitDay = pointToDay(e.clientX, e.clientY);
              if (hitDay === null) return;
              e.stopPropagation();
              stopAutoDemo();

              // Grabbing either existing white endpoint stretches/shrinks from the opposite anchor
              let anchor = hitDay;
              let activeCap: "start" | "end" = "end";
              if (pickingAnchor === null) {
                if (hitDay === rangeRef.current.start && rangeRef.current.start !== rangeRef.current.end) {
                  anchor = rangeRef.current.end;
                  activeCap = "start";
                } else if (hitDay === rangeRef.current.end) {
                  anchor = rangeRef.current.start;
                  activeCap = "end";
                }
              }

              dragRef.current = {
                tracking: true,
                dragging: false,
                pointerId: e.pointerId,
                anchorDay: anchor,
                originDay: hitDay,
                startX: e.clientX,
                startY: e.clientY,
                activeCap,
              };

              if (hitDay === rangeRef.current.start) {
                startCap.current.ts = 0.92;
                wakeRef.current();
              } else if (hitDay === rangeRef.current.end) {
                endCap.current.ts = 0.92;
                wakeRef.current();
              }
            }}
            onPointerMove={(e) => {
              const d = dragRef.current;
              if (!d.tracking || d.pointerId !== e.pointerId) return;
              const dx = e.clientX - d.startX;
              const dy = e.clientY - d.startY;

              if (!d.dragging && Math.hypot(dx, dy) > 4) {
                d.dragging = true;
                setPickingAnchor(null);
                capturePointer(e.currentTarget, e.pointerId);
              }
              if (!d.dragging) return;

              const hitDay = pointToDay(e.clientX, e.clientY);
              if (hitDay === null) return;

              const nextStart = Math.min(d.anchorDay, hitDay);
              const nextEnd = Math.max(d.anchorDay, hitDay);
              d.activeCap = hitDay < d.anchorDay ? "start" : "end";
              startCap.current.ts = d.activeCap === "start" ? 0.92 : 1;
              endCap.current.ts = d.activeCap === "end" ? 0.92 : 1;

              if (nextStart !== rangeRef.current.start || nextEnd !== rangeRef.current.end) {
                setRangeStart(nextStart);
                setRangeEnd(nextEnd);
                setFocusedDay(hitDay);
              }
            }}
            onPointerUp={(e) => finishPointerDrag(e, false)}
            onPointerCancel={(e) => finishPointerDrag(e, true)}
            className="relative grid grid-cols-7 gap-y-[3px]"
            style={{ touchAction: "none" }}
          >
            {/* Floating spring endpoint caps (rendered cleanly beneath day numerals) */}
            <span
              ref={startCapRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 z-10 h-[28px] w-[28px] rounded-[9px] bg-[#FAFAFA] will-change-transform"
            />
            <span
              ref={endCapRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 z-10 h-[28px] w-[28px] rounded-[9px] bg-[#FAFAFA] will-change-transform"
            />

            {Array.from({ length: DAYS_COUNT }, (_, idx) => {
              const day = idx + 1;
              const col = idx % COLS;
              const isStart = day === rangeStart;
              const isEnd = day === rangeEnd;
              const isEndpoint = isStart || isEnd;
              const isSingle = rangeStart === rangeEnd;
              const isInRange = day > rangeStart && day < rangeEnd;
              const isPreviewOnly =
                pickingAnchor !== null &&
                hoveredDay !== null &&
                day >= previewStart &&
                day <= previewEnd &&
                !isEndpoint;
              const isHovered = interactive && hoveredDay === day && !isEndpoint;

              // Seamless range connector strip geometry with crisp row-wrap rounding
              const showStrip = !isSingle && (isInRange || isStart || isEnd);
              let stripClass = "";
              if (showStrip) {
                if (isStart && col < COLS - 1) {
                  stripClass = "left-1/2 right-0";
                } else if (isEnd && col > 0) {
                  stripClass = "left-0 right-1/2";
                } else if (isInRange) {
                  const roundLeft = col === 0 ? "rounded-l-[9px] left-[2px]" : "left-0";
                  const roundRight = col === COLS - 1 ? "rounded-r-[9px] right-[2px]" : "right-0";
                  stripClass = `${roundLeft} ${roundRight}`;
                }
              }

              return (
                <button
                  key={day}
                  ref={(el) => {
                    dayBtnRefs.current[idx] = el;
                  }}
                  type="button"
                  data-testid={`cal-day-${day}`}
                  aria-label={`${MONTH_SHORT} ${day}, 2026`}
                  aria-pressed={isEndpoint || isInRange}
                  disabled={!interactive}
                  tabIndex={interactive && focusedDay === day ? 0 : -1}
                  onPointerEnter={(e) => {
                    if (interactive && e.pointerType !== "touch") setHoveredDay(day);
                  }}
                  onClick={(e) => {
                    if (!interactive) return;
                    e.stopPropagation();
                    if (suppressClickRef.current) return;
                    stopAutoDemo();
                    setFocusedDay(day);

                    if (pickingAnchor === null) {
                      setPickingAnchor(day);
                      setRangeStart(day);
                      setRangeEnd(day);
                      announceRange(day, day);
                    } else {
                      const nextStart = Math.min(pickingAnchor, day);
                      const nextEnd = Math.max(pickingAnchor, day);
                      setPickingAnchor(null);
                      setRangeStart(nextStart);
                      setRangeEnd(nextEnd);
                      announceRange(nextStart, nextEnd);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (!interactive) return;
                    let delta = 0;
                    if (e.key === "ArrowRight") delta = 1;
                    else if (e.key === "ArrowLeft") delta = -1;
                    else if (e.key === "ArrowDown") delta = COLS;
                    else if (e.key === "ArrowUp") delta = -COLS;
                    else if (e.key === "Home") delta = 1 - day;
                    else if (e.key === "End") delta = DAYS_COUNT - day;

                    if (delta !== 0) {
                      e.preventDefault();
                      stopAutoDemo();
                      const nextDay = clamp(day + delta, 1, DAYS_COUNT);
                      setFocusedDay(nextDay);
                      if (e.shiftKey) {
                        const anchor = pickingAnchor ?? rangeStart;
                        const s = Math.min(anchor, nextDay);
                        const end = Math.max(anchor, nextDay);
                        setRangeStart(s);
                        setRangeEnd(end);
                        announceRange(s, end);
                      }
                      dayBtnRefs.current[nextDay - 1]?.focus();
                    }
                  }}
                  className={`relative flex h-[28px] w-[32px] items-center justify-center text-[11.5px] leading-none tabular-nums focus-visible:z-30 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-white/55 ${
                    interactive
                      ? isEndpoint
                        ? "cursor-grab active:cursor-grabbing"
                        : "cursor-pointer"
                      : "pointer-events-none"
                  }`}
                >
                  {stripClass ? (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-0 z-0 bg-[#2C2C2C] ${stripClass}`}
                    />
                  ) : null}

                  {isPreviewOnly && !stripClass ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 inset-x-[2px] z-0 rounded-[8px] bg-[#252525]"
                    />
                  ) : isHovered && !stripClass ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 inset-x-[2px] z-0 rounded-[8px] bg-[#262626]"
                    />
                  ) : null}

                  <span
                    className={`relative z-20 transition-colors duration-120 ${
                      isEndpoint
                        ? "font-semibold text-[#141414]"
                        : isInRange
                          ? "font-medium text-[#E8E8E8]"
                          : isHovered || isPreviewOnly
                            ? "font-medium text-[#F0F0F0]"
                            : "font-normal text-[#A8A8A8]"
                    }`}
                  >
                    {day}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveMessage}
      </span>
    </div>
  );
}
