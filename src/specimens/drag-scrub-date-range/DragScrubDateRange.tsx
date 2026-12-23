"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface DragScrubDateRangeProps {
  monthLabel?: string;
  monthShort?: string;
  /** Number of days in the displayed month (default 28 for Feb 2026 4×7 grid). */
  daysCount?: number;
  startDay?: number;
  endDay?: number;
  defaultStart?: number;
  defaultEnd?: number;
  onRangeChange?: (start: number, end: number) => void;
  disabled?: boolean;
  className?: string;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"] as const;
const COLS = 7;
const CAL_W = 248;
const CAL_H = 192;
const CELL_W = 32;
const CELL_H = 28;
const ROW_GAP = 3;
const ROW_STEP = CELL_H + ROW_GAP;
const CAP_SIZE = 28;
const CAP_OFFSET_X = (CELL_W - CAP_SIZE) / 2;

const CAP_K = 440;
const CAP_DAMP = 2 * Math.sqrt(CAP_K) * 0.8;
const SCALE_K = 480;
const SCALE_DAMP = 2 * Math.sqrt(SCALE_K) * 0.72;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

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

function dayToCoords(day: number, daysCount: number) {
  const idx = clamp(day - 1, 0, daysCount - 1);
  return {
    x: (idx % COLS) * CELL_W + CAP_OFFSET_X,
    y: Math.floor(idx / COLS) * ROW_STEP,
  };
}

function makeCap(day: number, daysCount: number): CapSpring {
  const { x, y } = dayToCoords(day, daysCount);
  return { x, vx: 0, tx: x, y, vy: 0, ty: y, scale: 1, vs: 0, ts: 1 };
}

export function DragScrubDateRange({
  monthLabel = "Feb 2026",
  monthShort = "Feb",
  daysCount = 28,
  startDay,
  endDay,
  defaultStart = 9,
  defaultEnd = 14,
  onRangeChange,
  disabled = false,
  className = "",
}: DragScrubDateRangeProps) {
  const safeDays = clamp(daysCount, 28, 31);
  const rows = Math.ceil(safeDays / COLS);
  const initStart = clamp(Math.min(startDay ?? defaultStart, endDay ?? defaultEnd), 1, safeDays);
  const initEnd = clamp(Math.max(startDay ?? defaultStart, endDay ?? defaultEnd), 1, safeDays);

  const [internalRange, setInternalRange] = useState({ start: initStart, end: initEnd });
  const rangeStart = startDay !== undefined && endDay !== undefined
    ? clamp(Math.min(startDay, endDay), 1, safeDays)
    : internalRange.start;
  const rangeEnd = startDay !== undefined && endDay !== undefined
    ? clamp(Math.max(startDay, endDay), 1, safeDays)
    : internalRange.end;

  const [pickingAnchor, setPickingAnchor] = useState<number | null>(null);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [focusedDay, setFocusedDay] = useState(initStart);
  const [stageScale, setStageScale] = useState(1);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveMessage, setLiveMessage] = useState("");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const startCapRef = useRef<HTMLSpanElement | null>(null);
  const endCapRef = useRef<HTMLSpanElement | null>(null);
  const dayBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const rangeRef = useRef({ start: rangeStart, end: rangeEnd });
  const onRangeChangeRef = useRef(onRangeChange);
  const reducedRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});
  const suppressClickRef = useRef(false);

  const dragRef = useRef({
    tracking: false,
    dragging: false,
    pointerId: -1,
    anchorDay: initStart,
    startX: 0,
    startY: 0,
    activeCap: "end" as "start" | "end",
  });

  const startCap = useRef<CapSpring>(makeCap(rangeStart, safeDays));
  const endCap = useRef<CapSpring>(makeCap(rangeEnd, safeDays));

  useEffect(() => {
    onRangeChangeRef.current = onRangeChange;
  }, [onRangeChange]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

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

  const formatSummary = (start: number, end: number) =>
    start === end ? `${monthShort} ${start} · 1d` : `${monthShort} ${start} – ${end} · ${end - start + 1}d`;

  const paintCaps = useCallback(() => {
    const s = startCap.current;
    const e = endCap.current;
    const single = rangeRef.current.start === rangeRef.current.end;

    if (startCapRef.current) {
      startCapRef.current.style.transform = `translate(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px) scale(${s.scale.toFixed(4)})`;
    }
    if (endCapRef.current) {
      endCapRef.current.style.transform = `translate(${e.x.toFixed(2)}px, ${e.y.toFixed(2)}px) scale(${e.scale.toFixed(4)})`;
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

  useLayoutEffect(() => {
    paintCaps();
  }, [paintCaps]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) snapCaps();
  }, [reducedMotion, snapCaps]);

  useEffect(() => {
    if (!disabled) return;
    const d = dragRef.current;
    if (d.tracking || d.dragging) {
      if (d.dragging && gridRef.current) {
        try {
          if (gridRef.current.hasPointerCapture(d.pointerId)) {
            gridRef.current.releasePointerCapture(d.pointerId);
          }
        } catch {}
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
  }, [disabled, snapCaps]);

  useEffect(() => {
    rangeRef.current = { start: rangeStart, end: rangeEnd };
    const sc = dayToCoords(rangeStart, safeDays);
    const ec = dayToCoords(rangeEnd, safeDays);
    startCap.current.tx = sc.x;
    startCap.current.ty = sc.y;
    endCap.current.tx = ec.x;
    endCap.current.ty = ec.y;

    if (reducedMotion) {
      snapCaps();
      return;
    }
    wakeRef.current();
  }, [rangeStart, rangeEnd, safeDays, reducedMotion, snapCaps]);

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

  const setRange = useCallback(
    (s: number, e: number) => {
      const nextStart = clamp(Math.min(s, e), 1, safeDays);
      const nextEnd = clamp(Math.max(s, e), 1, safeDays);
      if (startDay === undefined || endDay === undefined) {
        setInternalRange({ start: nextStart, end: nextEnd });
      }
      onRangeChangeRef.current?.(nextStart, nextEnd);
    },
    [endDay, safeDays, startDay]
  );

  const pointToDay = useCallback(
    (clientX: number, clientY: number): number | null => {
      const grid = gridRef.current;
      if (!grid) return null;
      const rect = grid.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const normX = clamp((clientX - rect.left) / rect.width, 0, 0.9999);
      const normY = clamp((clientY - rect.top) / rect.height, 0, 0.9999);
      const col = Math.floor(normX * COLS);
      const row = Math.floor(normY * rows);
      return clamp(row * COLS + col + 1, 1, safeDays);
    },
    [rows, safeDays]
  );

  const announceRange = useCallback(
    (start: number, end: number) => {
      const days = end - start + 1;
      setLiveMessage(
        start === end
          ? `Selected ${monthShort} ${start}, 1 day`
          : `Selected ${monthShort} ${start} to ${monthShort} ${end}, ${days} days`
      );
    },
    [monthShort]
  );

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = dragRef.current;
    if (!d.tracking || d.pointerId !== e.pointerId) return;

    const wasDragging = d.dragging;
    d.tracking = false;
    d.dragging = false;
    d.pointerId = -1;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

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

  const previewStart =
    pickingAnchor !== null && hoveredDay !== null ? Math.min(pickingAnchor, hoveredDay) : rangeStart;
  const previewEnd =
    pickingAnchor !== null && hoveredDay !== null ? Math.max(pickingAnchor, hoveredDay) : rangeEnd;

  return (
    <div
      ref={containerRef}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden px-3 py-2 select-none ${className}`}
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
          className="flex h-[192px] w-[248px] flex-col rounded-[16px] bg-[#F4F4F4] px-[12px] py-[10px] dark:bg-[#1C1C1C]"
          style={
            stageScale < 1
              ? { transform: `scale(${stageScale.toFixed(4)})`, transformOrigin: "top left" }
              : undefined
          }
        >
          <div className="mb-[6px] flex h-[26px] items-center justify-between gap-2 px-0.5">
            <span className="text-[12px] leading-none font-semibold tracking-[-0.015em] text-[#141414] dark:text-[#F2F2F2]">
              {monthLabel}
            </span>
            <span
              data-testid="date-range-summary"
              className="inline-flex h-[22px] items-center rounded-[7px] bg-[#E8E8E8] px-2 text-[10.5px] leading-none font-medium text-[#333333] tabular-nums dark:bg-[#262626] dark:text-[#D8D8D8]"
            >
              {formatSummary(previewStart, previewEnd)}
            </span>
          </div>

          <div
            aria-hidden="true"
            className="mb-[3px] grid h-[16px] grid-cols-7 text-center text-[10px] leading-[16px] font-medium text-[#666666] dark:text-[#858585]"
          >
            {WEEKDAYS.map((day, idx) => (
              <span key={idx}>{day}</span>
            ))}
          </div>

          <div
            ref={gridRef}
            role="grid"
            aria-label={`${monthLabel} date range`}
            onPointerLeave={(e) => {
              if (e.pointerType !== "touch") setHoveredDay(null);
            }}
            onPointerDown={(e) => {
              if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
              const hitDay = pointToDay(e.clientX, e.clientY);
              if (hitDay === null) return;
              e.stopPropagation();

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
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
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
                setRange(nextStart, nextEnd);
                setFocusedDay(hitDay);
              }
            }}
            onPointerUp={(e) => finishPointerDrag(e, false)}
            onPointerCancel={(e) => finishPointerDrag(e, true)}
            className="relative grid grid-cols-7 gap-y-[3px]"
            style={{ touchAction: "none" }}
          >
            <span
              ref={startCapRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 z-10 h-[28px] w-[28px] rounded-[9px] bg-[#141414] dark:bg-[#FAFAFA]"
            />
            <span
              ref={endCapRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 z-10 h-[28px] w-[28px] rounded-[9px] bg-[#141414] dark:bg-[#FAFAFA]"
            />

            {Array.from({ length: safeDays }, (_, idx) => {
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
              const isHovered = !disabled && hoveredDay === day && !isEndpoint;

              const showStrip = !isSingle && (isInRange || isStart || isEnd);
              let stripClass = "";
              if (showStrip) {
                if (isStart && col < COLS - 1) stripClass = "left-1/2 right-0";
                else if (isEnd && col > 0) stripClass = "left-0 right-1/2";
                else if (isInRange) {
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
                  aria-label={`${monthShort} ${day}`}
                  aria-pressed={isEndpoint || isInRange}
                  disabled={disabled}
                  tabIndex={!disabled && focusedDay === day ? 0 : -1}
                  onPointerEnter={(e) => {
                    if (!disabled && e.pointerType !== "touch") setHoveredDay(day);
                  }}
                  onClick={(e) => {
                    if (disabled) return;
                    e.stopPropagation();
                    if (suppressClickRef.current) return;
                    setFocusedDay(day);

                    if (pickingAnchor === null) {
                      setPickingAnchor(day);
                      setRange(day, day);
                      announceRange(day, day);
                    } else {
                      const nextStart = Math.min(pickingAnchor, day);
                      const nextEnd = Math.max(pickingAnchor, day);
                      setPickingAnchor(null);
                      setRange(nextStart, nextEnd);
                      announceRange(nextStart, nextEnd);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (disabled) return;
                    let delta = 0;
                    if (e.key === "ArrowRight") delta = 1;
                    else if (e.key === "ArrowLeft") delta = -1;
                    else if (e.key === "ArrowDown") delta = COLS;
                    else if (e.key === "ArrowUp") delta = -COLS;
                    else if (e.key === "Home") delta = 1 - day;
                    else if (e.key === "End") delta = safeDays - day;

                    if (delta !== 0) {
                      e.preventDefault();
                      const nextDay = clamp(day + delta, 1, safeDays);
                      setFocusedDay(nextDay);
                      if (e.shiftKey) {
                        const anchor = pickingAnchor ?? rangeStart;
                        const s = Math.min(anchor, nextDay);
                        const end = Math.max(anchor, nextDay);
                        setRange(s, end);
                        announceRange(s, end);
                      }
                      dayBtnRefs.current[nextDay - 1]?.focus();
                    }
                  }}
                  className={`relative flex h-[28px] w-[32px] items-center justify-center text-[11.5px] leading-none tabular-nums focus-visible:z-30 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-black/40 dark:focus-visible:outline-white/55 ${
                    !disabled
                      ? isEndpoint
                        ? "cursor-grab active:cursor-grabbing"
                        : "cursor-pointer"
                      : "pointer-events-none"
                  }`}
                >
                  {stripClass ? (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-0 z-0 bg-[#E4E4E4] dark:bg-[#2C2C2C] ${stripClass}`}
                    />
                  ) : null}

                  {isPreviewOnly && !stripClass ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 inset-x-[2px] z-0 rounded-[8px] bg-[#EAEAEA] dark:bg-[#252525]"
                    />
                  ) : isHovered && !stripClass ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 inset-x-[2px] z-0 rounded-[8px] bg-[#E8E8E8] dark:bg-[#262626]"
                    />
                  ) : null}

                  <span
                    className={`relative z-20 transition-colors duration-120 ${
                      isEndpoint
                        ? "font-semibold text-white dark:text-[#141414]"
                        : isInRange
                          ? "font-medium text-[#1F1F1F] dark:text-[#E8E8E8]"
                          : isHovered || isPreviewOnly
                            ? "font-medium text-[#141414] dark:text-[#F0F0F0]"
                            : "font-normal text-[#666666] dark:text-[#A8A8A8]"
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
