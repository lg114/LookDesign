"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface DragScrubDateRangeProps {
  monthLabel?: string;
  monthShort?: string;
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
const ROW_STEP = 31;
const CAP_OFFSET_X = 2;

const CAP_K = 440;
const CAP_DAMP = 2 * Math.sqrt(CAP_K) * 0.8;
const SCALE_K = 480;
const SCALE_DAMP = 2 * Math.sqrt(SCALE_K) * 0.72;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

type Axis = { p: number; v: number; t: number };
type CapSpring = { x: Axis; y: Axis; s: Axis };

function stepAxis(a: Axis, k: number, d: number, dt: number, ep: number, ev: number): boolean {
  a.v += ((a.t - a.p) * k - a.v * d) * dt;
  a.p += a.v * dt;
  if (Math.abs(a.t - a.p) < ep && Math.abs(a.v) < ev) {
    a.p = a.t;
    a.v = 0;
    return false;
  }
  return true;
}

const dayCoords = (day: number, days: number) => {
  const idx = clamp(day - 1, 0, days - 1);
  return { x: (idx % COLS) * CELL_W + CAP_OFFSET_X, y: Math.floor(idx / COLS) * ROW_STEP };
};

const makeCap = (day: number, days: number): CapSpring => {
  const { x, y } = dayCoords(day, days);
  return { x: { p: x, v: 0, t: x }, y: { p: y, v: 0, t: y }, s: { p: 1, v: 0, t: 1 } };
};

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
  const isControlled = startDay !== undefined && endDay !== undefined;
  const initStart = clamp(Math.min(startDay ?? defaultStart, endDay ?? defaultEnd), 1, safeDays);
  const initEnd = clamp(Math.max(startDay ?? defaultStart, endDay ?? defaultEnd), 1, safeDays);

  const [internalRange, setInternalRange] = useState({ start: initStart, end: initEnd });
  const rangeStart = isControlled ? clamp(Math.min(startDay, endDay), 1, safeDays) : internalRange.start;
  const rangeEnd = isControlled ? clamp(Math.max(startDay, endDay), 1, safeDays) : internalRange.end;

  const [pickingAnchor, setPickingAnchor] = useState<number | null>(null);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [focusedDay, setFocusedDay] = useState(initStart);
  const [stageScale, setStageScale] = useState(1);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveMessage, setLiveMessage] = useState("");

  const dom = useRef({
    container: null as HTMLDivElement | null,
    grid: null as HTMLDivElement | null,
    startCap: null as HTMLSpanElement | null,
    endCap: null as HTMLSpanElement | null,
    dayBtns: [] as Array<HTMLButtonElement | null>,
  });
  const rt = useRef({
    range: { start: rangeStart, end: rangeEnd },
    onRangeChange,
    reduced: false,
    suppressClick: false,
    wake: () => {},
  });
  const drag = useRef({
    tracking: false,
    dragging: false,
    pointerId: -1,
    anchorDay: initStart,
    startX: 0,
    startY: 0,
    activeCap: "end" as "start" | "end",
  });
  const caps = useRef<[CapSpring, CapSpring]>([makeCap(rangeStart, safeDays), makeCap(rangeEnd, safeDays)]);

  const paintCaps = useCallback(() => {
    const [s, e] = caps.current;
    const d = dom.current;
    if (d.startCap) d.startCap.style.transform = `translate(${s.x.p.toFixed(2)}px, ${s.y.p.toFixed(2)}px) scale(${s.s.p.toFixed(4)})`;
    if (d.endCap) {
      d.endCap.style.transform = `translate(${e.x.p.toFixed(2)}px, ${e.y.p.toFixed(2)}px) scale(${e.s.p.toFixed(4)})`;
      d.endCap.style.opacity = rt.current.range.start === rt.current.range.end ? "0" : "1";
    }
  }, []);

  const snapCaps = useCallback(() => {
    for (const c of caps.current) for (const a of [c.x, c.y, c.s]) { a.p = a.t; a.v = 0; }
    paintCaps();
  }, [paintCaps]);

  useLayoutEffect(() => { rt.current.onRangeChange = onRangeChange; });
  useLayoutEffect(() => { paintCaps(); }, [paintCaps]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      setReducedMotion(mq.matches);
      if (mq.matches) snapCaps();
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [snapCaps]);

  useEffect(() => {
    const el = dom.current.container;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      const rect = entry?.contentRect;
      if (!rect || rect.width <= 0) return;
      const next = Math.round(clamp(Math.min(1, rect.width / CAL_W, rect.height > 0 ? rect.height / CAL_H : 1), 0.7, 1) * 1000) / 1000;
      setStageScale((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!disabled) return;
    const dr = drag.current;
    if (dr.dragging && dom.current.grid) {
      try { if (dom.current.grid.hasPointerCapture(dr.pointerId)) dom.current.grid.releasePointerCapture(dr.pointerId); } catch {}
    }
    dr.tracking = dr.dragging = false;
    dr.pointerId = -1;
    rt.current.suppressClick = false;
    setHoveredDay(null);
    setPickingAnchor(null);
    setLiveMessage("");
    caps.current[0].s.t = caps.current[1].s.t = 1;
    if (rt.current.reduced) snapCaps();
    else rt.current.wake();
  }, [disabled, snapCaps]);

  useEffect(() => {
    rt.current.range = { start: rangeStart, end: rangeEnd };
    const sc = dayCoords(rangeStart, safeDays);
    const ec = dayCoords(rangeEnd, safeDays);
    caps.current[0].x.t = sc.x;
    caps.current[0].y.t = sc.y;
    caps.current[1].x.t = ec.x;
    caps.current[1].y.t = ec.y;
    if (reducedMotion) snapCaps();
    else rt.current.wake();
  }, [rangeStart, rangeEnd, safeDays, reducedMotion, snapCaps]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      if (rt.current.reduced) { snapCaps(); lastTs = 0; return; }
      let active = false;
      for (const c of caps.current) {
        if (stepAxis(c.x, CAP_K, CAP_DAMP, dt, 0.08, 0.4)) active = true;
        if (stepAxis(c.y, CAP_K, CAP_DAMP, dt, 0.08, 0.4)) active = true;
        if (stepAxis(c.s, SCALE_K, SCALE_DAMP, dt, 0.001, 0.01)) active = true;
      }
      paintCaps();
      if (active) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };
    const r = rt.current;
    r.wake = () => {
      if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); }
    };
    return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [paintCaps, snapCaps]);

  const setRange = (s: number, e: number) => {
    const nextStart = clamp(Math.min(s, e), 1, safeDays);
    const nextEnd = clamp(Math.max(s, e), 1, safeDays);
    if (!isControlled) setInternalRange({ start: nextStart, end: nextEnd });
    rt.current.onRangeChange?.(nextStart, nextEnd);
  };

  const pointToDay = (clientX: number, clientY: number): number | null => {
    const rect = dom.current.grid?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const col = Math.floor(clamp((clientX - rect.left) / rect.width, 0, 0.9999) * COLS);
    const row = Math.floor(clamp((clientY - rect.top) / rect.height, 0, 0.9999) * rows);
    return clamp(row * COLS + col + 1, 1, safeDays);
  };

  const announce = (s: number, e: number) =>
    setLiveMessage(s === e ? `Selected ${monthShort} ${s}, 1 day` : `Selected ${monthShort} ${s} to ${monthShort} ${e}, ${e - s + 1} days`);

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const dr = drag.current;
    if (!dr.tracking || dr.pointerId !== e.pointerId) return;
    const wasDragging = dr.dragging;
    dr.tracking = dr.dragging = false;
    dr.pointerId = -1;
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    caps.current[0].s.t = caps.current[1].s.t = 1;
    if (!rt.current.reduced) {
      caps.current[dr.activeCap === "start" ? 0 : 1].s.v = 0.85;
      rt.current.wake();
    } else snapCaps();
    if (wasDragging && !cancelled) {
      rt.current.suppressClick = true;
      requestAnimationFrame(() => { rt.current.suppressClick = false; });
      announce(rt.current.range.start, rt.current.range.end);
    }
  };

  const previewStart = pickingAnchor !== null && hoveredDay !== null ? Math.min(pickingAnchor, hoveredDay) : rangeStart;
  const previewEnd = pickingAnchor !== null && hoveredDay !== null ? Math.max(pickingAnchor, hoveredDay) : rangeEnd;

  return (
    <div ref={(el) => { dom.current.container = el; }} className={`relative flex h-full w-full items-center justify-center overflow-hidden px-3 py-2 select-none ${className}`}>
      <div className="relative shrink-0" style={{ width: `${(CAL_W * stageScale).toFixed(2)}px`, height: `${(CAL_H * stageScale).toFixed(2)}px` }}>
        <div
          data-testid="drag-scrub-date-range"
          data-start={rangeStart}
          data-end={rangeEnd}
          className="flex h-[192px] w-[248px] flex-col rounded-[16px] bg-[#F4F4F4] px-[12px] py-[10px] dark:bg-[#1C1C1C]"
          style={stageScale < 1 ? { transform: `scale(${stageScale.toFixed(4)})`, transformOrigin: "top left" } : undefined}
        >
          <div className="mb-[6px] flex h-[26px] items-center justify-between gap-2 px-0.5">
            <span className="text-[12px] leading-none font-semibold tracking-[-0.015em] text-[#141414] dark:text-[#F2F2F2]">{monthLabel}</span>
            <span data-testid="date-range-summary" className="inline-flex h-[22px] items-center rounded-[7px] bg-[#E8E8E8] px-2 text-[10.5px] leading-none font-medium text-[#333333] tabular-nums dark:bg-[#262626] dark:text-[#D8D8D8]">
              {previewStart === previewEnd ? `${monthShort} ${previewStart} · 1d` : `${monthShort} ${previewStart} – ${previewEnd} · ${previewEnd - previewStart + 1}d`}
            </span>
          </div>

          <div aria-hidden="true" className="mb-[3px] grid h-[16px] grid-cols-7 text-center text-[10px] leading-[16px] font-medium text-[#666666] dark:text-[#858585]">
            {WEEKDAYS.map((day, idx) => <span key={idx}>{day}</span>)}
          </div>

          <div
            ref={(el) => { dom.current.grid = el; }}
            role="grid"
            aria-label={`${monthLabel} date range`}
            onPointerLeave={(e) => { if (e.pointerType !== "touch") setHoveredDay(null); }}
            onPointerDown={(e) => {
              if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
              const hit = pointToDay(e.clientX, e.clientY);
              if (hit === null) return;
              e.stopPropagation();
              const cur = rt.current.range;
              const isStartGrab = pickingAnchor === null && hit === cur.start && cur.start !== cur.end;
              const isEndGrab = pickingAnchor === null && !isStartGrab && hit === cur.end;
              drag.current = {
                tracking: true,
                dragging: false,
                pointerId: e.pointerId,
                anchorDay: isStartGrab ? cur.end : isEndGrab ? cur.start : hit,
                startX: e.clientX,
                startY: e.clientY,
                activeCap: isStartGrab ? "start" : "end",
              };
              if (hit === cur.start || hit === cur.end) {
                caps.current[hit === cur.start ? 0 : 1].s.t = 0.92;
                rt.current.wake();
              }
            }}
            onPointerMove={(e) => {
              const dr = drag.current;
              if (!dr.tracking || dr.pointerId !== e.pointerId) return;
              if (!dr.dragging && Math.hypot(e.clientX - dr.startX, e.clientY - dr.startY) > 4) {
                dr.dragging = true;
                setPickingAnchor(null);
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
              }
              if (!dr.dragging) return;
              const hit = pointToDay(e.clientX, e.clientY);
              if (hit === null) return;
              const ns = Math.min(dr.anchorDay, hit);
              const ne = Math.max(dr.anchorDay, hit);
              dr.activeCap = hit < dr.anchorDay ? "start" : "end";
              caps.current[0].s.t = dr.activeCap === "start" ? 0.92 : 1;
              caps.current[1].s.t = dr.activeCap === "end" ? 0.92 : 1;
              if (ns !== rt.current.range.start || ne !== rt.current.range.end) {
                setRange(ns, ne);
                setFocusedDay(hit);
              }
            }}
            onPointerUp={(e) => finishDrag(e, false)}
            onPointerCancel={(e) => finishDrag(e, true)}
            className="relative grid grid-cols-7 gap-y-[3px]"
            style={{ touchAction: "none" }}
          >
            <span ref={(el) => { dom.current.startCap = el; }} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-10 h-[28px] w-[28px] rounded-[9px] bg-[#141414] dark:bg-[#FAFAFA]" />
            <span ref={(el) => { dom.current.endCap = el; }} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-10 h-[28px] w-[28px] rounded-[9px] bg-[#141414] dark:bg-[#FAFAFA]" />

            {Array.from({ length: safeDays }, (_, idx) => {
              const day = idx + 1;
              const col = idx % COLS;
              const isStart = day === rangeStart;
              const isEnd = day === rangeEnd;
              const isEndpoint = isStart || isEnd;
              const isInRange = day > rangeStart && day < rangeEnd;
              const isPreview = pickingAnchor !== null && hoveredDay !== null && day >= previewStart && day <= previewEnd && !isEndpoint;
              const isHovered = !disabled && hoveredDay === day && !isEndpoint;

              const stripCls =
                rangeStart === rangeEnd ? ""
                  : isStart && col < COLS - 1 ? "left-1/2 right-0"
                    : isEnd && col > 0 ? "left-0 right-1/2"
                      : isInRange ? `${col === 0 ? "rounded-l-[9px] left-[2px]" : "left-0"} ${col === COLS - 1 ? "rounded-r-[9px] right-[2px]" : "right-0"}`
                        : "";

              return (
                <button
                  key={day}
                  ref={(el) => { dom.current.dayBtns[idx] = el; }}
                  type="button"
                  data-testid={`cal-day-${day}`}
                  aria-label={`${monthShort} ${day}`}
                  aria-pressed={isEndpoint || isInRange}
                  disabled={disabled}
                  tabIndex={!disabled && focusedDay === day ? 0 : -1}
                  onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch") setHoveredDay(day); }}
                  onClick={(e) => {
                    if (disabled) return;
                    e.stopPropagation();
                    if (rt.current.suppressClick) return;
                    setFocusedDay(day);
                    if (pickingAnchor === null) {
                      setPickingAnchor(day);
                      setRange(day, day);
                      announce(day, day);
                    } else {
                      const s = Math.min(pickingAnchor, day);
                      const en = Math.max(pickingAnchor, day);
                      setPickingAnchor(null);
                      setRange(s, en);
                      announce(s, en);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (disabled) return;
                    const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" ? COLS : e.key === "ArrowUp" ? -COLS : e.key === "Home" ? 1 - day : e.key === "End" ? safeDays - day : 0;
                    if (!delta) return;
                    e.preventDefault();
                    const nextDay = clamp(day + delta, 1, safeDays);
                    setFocusedDay(nextDay);
                    if (e.shiftKey) {
                      const anchor = pickingAnchor ?? rangeStart;
                      const s = Math.min(anchor, nextDay);
                      const en = Math.max(anchor, nextDay);
                      setRange(s, en);
                      announce(s, en);
                    }
                    dom.current.dayBtns[nextDay - 1]?.focus();
                  }}
                  className={`relative flex h-[28px] w-[32px] items-center justify-center text-[11.5px] leading-none tabular-nums focus-visible:z-30 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-black/40 dark:focus-visible:outline-white/55 ${!disabled ? (isEndpoint ? "cursor-grab active:cursor-grabbing" : "cursor-pointer") : "pointer-events-none"}`}
                >
                  {stripCls ? (
                    <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 z-0 bg-[#E4E4E4] dark:bg-[#2C2C2C] ${stripCls}`} />
                  ) : isPreview ? (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 inset-x-[2px] z-0 rounded-[8px] bg-[#EAEAEA] dark:bg-[#252525]" />
                  ) : isHovered ? (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 inset-x-[2px] z-0 rounded-[8px] bg-[#E8E8E8] dark:bg-[#262626]" />
                  ) : null}
                  <span className={`relative z-20 transition-colors duration-120 ${isEndpoint ? "font-semibold text-white dark:text-[#141414]" : isInRange ? "font-medium text-[#1F1F1F] dark:text-[#E8E8E8]" : isHovered || isPreview ? "font-medium text-[#141414] dark:text-[#F0F0F0]" : "font-normal text-[#666666] dark:text-[#A8A8A8]"}`}>
                    {day}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveMessage}</span>
    </div>
  );
}
