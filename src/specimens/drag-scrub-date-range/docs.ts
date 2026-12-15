import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark Drag-Scrub Date Range calendar component supporting three seamless selection gestures — direct pointer drag-scrub across days, grabbing either existing start/end white endpoint cap to stretch or shrink the range like an elastic band, and classic click-start / hover-preview / click-end selection — with two floating 2nd-order spring endpoint caps (#FAFAFA with #141414 numerals) gliding smoothly over a connected flat #2C2C2C range ribbon that auto-rounds across week boundaries. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing date utilities or range picker state, locale/weekday conventions, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to bind to real Date objects (startDate/endDate + month switcher) or day numbers for a single month, and (b) whether selection should be controlled (value/onChange) or managed internally. Wait for my go-ahead.

1. Calendar Geometry & Pure-Flat Connected Ribbon (zero borders or inset highlights)
- Outer calendar card (248×192px, rounded-[16px], bg-[#1C1C1C], px-[12px] py-[10px], with ResizeObserver proportional scaling clamped 0.7..1 only for narrow containers):
  - Top bar (h-[26px] mb-[6px]): left month label (#F2F2F2 semibold), right live range summary pill (bg-[#262626] rounded-[7px] text-[#D8D8D8] tabular-nums, e.g. "Feb 9 – 14 · 6d").
  - Weekday header (7 cols, text-[#858585] for AA contrast).
  - 7-column day grid (32×28px cells, gap-y-[3px], rowStep = 31px):
    - Connected range strip (z-0, bg-[#2C2C2C]): start cell connects right-half (left-1/2 right-0 unless col=6), end cell connects left-half (left-0 right-1/2 unless col=0), interior cells span full width and auto-round outer week edges (rounded-l-[9px] on Sunday col=0, rounded-r-[9px] on Saturday col=6).
    - Two floating endpoint caps (z-10, 28×28px rounded-[9px] bg-[#FAFAFA]) glide beneath day numerals (z-20, #141414 semibold on endpoints, #E8E8E8 inside range, #A8A8A8 outside). Hide end cap cleanly when start === end.

2. 2nd-Order Spring Endpoints, Grid Math Hit-Testing & Accessibility
- Drive both start and end cap (x, y, scale) inside one demand-driven rAF loop (position stiffness 440 dampingRatio 0.80; press scale stiffness 480 dampingRatio 0.72 targeting 0.92 while grabbed and +0.85 bounce kick on release; dt clamped <= 32ms; stops cleanly when settled). Initialize cap positions imperatively inside useLayoutEffect (zero JSX inline transform on caps) so React re-renders never flash live rAF frames.
- Map pointer coordinates directly from gridRef.getBoundingClientRect() (pure math, zero elementFromPoint overhead) with pointer capture (> 4px drag threshold): pressing an existing start/end cap anchors the opposite endpoint so dragging stretches or flips the range seamlessly; pressing any other day scrubs a new range from that anchor.
- Support roving tabIndex 2D arrow-key navigation, Shift+Arrow range extension, dedicated sr-only role="status" aria-live="polite" announcements, and instant snapping under prefers-reduced-motion: reduce.

3. Check
- Dragging across days scrubs a live connected range smoothly; grabbing either white endpoint stretches or shrinks the interval (even crossing past the opposite edge or wrapping across weeks); clicking twice or using Shift+Arrow selects cleanly with zero layout shift.`,
  code: `"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface DragScrubDateRangeProps {
  monthLabel?: string;
  monthShort?: string;
  /** Number of days in the displayed month (default 28 for Feb 2026 4×7 grid). */
  daysCount?: number;
  defaultStart?: number;
  defaultEnd?: number;
  onRangeChange?: (start: number, end: number) => void;
  className?: string;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"] as const;
const COLS = 7;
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
  defaultStart = 9,
  defaultEnd = 14,
  onRangeChange,
  className = "",
}: DragScrubDateRangeProps) {
  const safeDays = clamp(daysCount, 28, 31);
  const rows = Math.ceil(safeDays / COLS);
  const initStart = clamp(Math.min(defaultStart, defaultEnd), 1, safeDays);
  const initEnd = clamp(Math.max(defaultStart, defaultEnd), 1, safeDays);

  const [rangeStart, setRangeStart] = useState(initStart);
  const [rangeEnd, setRangeEnd] = useState(initEnd);
  const [pickingAnchor, setPickingAnchor] = useState<number | null>(null);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [focusedDay, setFocusedDay] = useState(initStart);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveMessage, setLiveMessage] = useState("");

  const gridRef = useRef<HTMLDivElement | null>(null);
  const startCapRef = useRef<HTMLSpanElement | null>(null);
  const endCapRef = useRef<HTMLSpanElement | null>(null);
  const dayBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const rangeRef = useRef({ start: initStart, end: initEnd });
  const reducedRef = useRef(false);
  const onRangeChangeRef = useRef(onRangeChange);
  const wakeRef = useRef<() => void>(() => {});
  const suppressClickRef = useRef(false);

  const dragRef = useRef<{
    tracking: boolean;
    dragging: boolean;
    pointerId: number;
    anchorDay: number;
    startX: number;
    startY: number;
    activeCap: "start" | "end";
  }>({
    tracking: false,
    dragging: false,
    pointerId: -1,
    anchorDay: initStart,
    startX: 0,
    startY: 0,
    activeCap: "end",
  });

  const startCap = useRef<CapSpring>(makeCap(initStart, safeDays));
  const endCap = useRef<CapSpring>(makeCap(initEnd, safeDays));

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

  const paintCaps = useCallback(() => {
    const s = startCap.current;
    const e = endCap.current;
    const single = rangeRef.current.start === rangeRef.current.end;
    if (startCapRef.current) {
      startCapRef.current.style.transform = \`translate3d(\${s.x.toFixed(2)}px, \${s.y.toFixed(2)}px, 0) scale(\${s.scale.toFixed(4)})\`;
    }
    if (endCapRef.current) {
      endCapRef.current.style.transform = \`translate3d(\${e.x.toFixed(2)}px, \${e.y.toFixed(2)}px, 0) scale(\${e.scale.toFixed(4)})\`;
      endCapRef.current.style.opacity = single ? "0" : "1";
    }
  }, []);

  const snapCaps = useCallback(() => {
    for (const c of [startCap.current, endCap.current]) {
      c.x = c.tx; c.vx = 0;
      c.y = c.ty; c.vy = 0;
      c.scale = c.ts; c.vs = 0;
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
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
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
        if (Math.abs(c.tx - c.x) < 0.08 && Math.abs(c.vx) < 0.4) { c.x = c.tx; c.vx = 0; }
        else active = true;

        c.vy += ((c.ty - c.y) * CAP_K - c.vy * CAP_DAMP) * dt;
        c.y += c.vy * dt;
        if (Math.abs(c.ty - c.y) < 0.08 && Math.abs(c.vy) < 0.4) { c.y = c.ty; c.vy = 0; }
        else active = true;

        c.vs += ((c.ts - c.scale) * SCALE_K - c.vs * SCALE_DAMP) * dt;
        c.scale += c.vs * dt;
        if (Math.abs(c.ts - c.scale) < 0.001 && Math.abs(c.vs) < 0.01) { c.scale = c.ts; c.vs = 0; }
        else active = true;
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

  const pointToDay = useCallback(
    (clientX: number, clientY: number): number | null => {
      const grid = gridRef.current;
      if (!grid) return null;
      const rect = grid.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const col = Math.floor(clamp((clientX - rect.left) / rect.width, 0, 0.9999) * COLS);
      const row = Math.floor(clamp((clientY - rect.top) / rect.height, 0, 0.9999) * rows);
      return clamp(row * COLS + col + 1, 1, safeDays);
    },
    [rows, safeDays]
  );

  const commitRange = useCallback(
    (start: number, end: number, notify = true) => {
      setRangeStart(start);
      setRangeEnd(end);
      if (notify) {
        onRangeChangeRef.current?.(start, end);
        const days = end - start + 1;
        setLiveMessage(
          start === end
            ? \`Selected \${monthShort} \${start}, 1 day\`
            : \`Selected \${monthShort} \${start} to \${monthShort} \${end}, \${days} days\`
        );
      }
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
      requestAnimationFrame(() => { suppressClickRef.current = false; });
      commitRange(rangeRef.current.start, rangeRef.current.end, true);
    }
  };

  const previewStart =
    pickingAnchor !== null && hoveredDay !== null ? Math.min(pickingAnchor, hoveredDay) : rangeStart;
  const previewEnd =
    pickingAnchor !== null && hoveredDay !== null ? Math.max(pickingAnchor, hoveredDay) : rangeEnd;
  const summary =
    previewStart === previewEnd
      ? \`\${monthShort} \${previewStart} · 1d\`
      : \`\${monthShort} \${previewStart} – \${previewEnd} · \${previewEnd - previewStart + 1}d\`;

  return (
    <div
      className={\`flex w-[248px] flex-col rounded-[16px] bg-[#1C1C1C] px-[12px] py-[10px] select-none \${className}\`}
    >
      <div className="mb-[6px] flex h-[26px] items-center justify-between gap-2 px-0.5">
        <span className="text-[12px] leading-none font-semibold tracking-[-0.015em] text-[#F2F2F2]">
          {monthLabel}
        </span>
        <span className="inline-flex h-[22px] items-center rounded-[7px] bg-[#262626] px-2 text-[10.5px] leading-none font-medium text-[#D8D8D8] tabular-nums">
          {summary}
        </span>
      </div>

      <div
        aria-hidden="true"
        className="mb-[3px] grid h-[16px] grid-cols-7 text-center text-[10px] leading-[16px] font-medium text-[#858585]"
      >
        {WEEKDAYS.map((day, idx) => (
          <span key={idx}>{day}</span>
        ))}
      </div>

      <div
        ref={gridRef}
        role="grid"
        aria-label={\`\${monthLabel} date range\`}
        onPointerLeave={(e) => { if (e.pointerType !== "touch") setHoveredDay(null); }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          const hitDay = pointToDay(e.clientX, e.clientY);
          if (hitDay === null) return;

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
          if (!d.dragging && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 4) {
            d.dragging = true;
            setPickingAnchor(null);
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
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

        {Array.from({ length: safeDays }, (_, idx) => {
          const day = idx + 1;
          const col = idx % COLS;
          const isStart = day === rangeStart;
          const isEnd = day === rangeEnd;
          const isEndpoint = isStart || isEnd;
          const isSingle = rangeStart === rangeEnd;
          const isInRange = day > rangeStart && day < rangeEnd;
          const isPreviewOnly =
            pickingAnchor !== null && hoveredDay !== null && day >= previewStart && day <= previewEnd && !isEndpoint;
          const isHovered = hoveredDay === day && !isEndpoint;

          const showStrip = !isSingle && (isInRange || isStart || isEnd);
          let stripClass = "";
          if (showStrip) {
            if (isStart && col < COLS - 1) stripClass = "left-1/2 right-0";
            else if (isEnd && col > 0) stripClass = "left-0 right-1/2";
            else if (isInRange) {
              stripClass = \`\${col === 0 ? "rounded-l-[9px] left-[2px]" : "left-0"} \${col === COLS - 1 ? "rounded-r-[9px] right-[2px]" : "right-0"}\`;
            }
          }

          return (
            <button
              key={day}
              ref={(el) => { dayBtnRefs.current[idx] = el; }}
              type="button"
              aria-label={\`\${monthShort} \${day}\`}
              aria-pressed={isEndpoint || isInRange}
              tabIndex={focusedDay === day ? 0 : -1}
              onPointerEnter={(e) => { if (e.pointerType !== "touch") setHoveredDay(day); }}
              onClick={() => {
                if (suppressClickRef.current) return;
                setFocusedDay(day);
                if (pickingAnchor === null) {
                  setPickingAnchor(day);
                  commitRange(day, day, true);
                } else {
                  setPickingAnchor(null);
                  commitRange(Math.min(pickingAnchor, day), Math.max(pickingAnchor, day), true);
                }
              }}
              onKeyDown={(e) => {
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
                    commitRange(Math.min(anchor, nextDay), Math.max(anchor, nextDay), true);
                  }
                  dayBtnRefs.current[nextDay - 1]?.focus();
                }
              }}
              className={\`relative flex h-[28px] w-[32px] items-center justify-center text-[11.5px] leading-none tabular-nums focus-visible:z-30 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-white/55 \${
                isEndpoint ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
              }\`}
            >
              {stripClass ? (
                <span aria-hidden="true" className={\`pointer-events-none absolute inset-y-0 z-0 bg-[#2C2C2C] \${stripClass}\`} />
              ) : null}
              {isPreviewOnly && !stripClass ? (
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 inset-x-[2px] z-0 rounded-[8px] bg-[#252525]" />
              ) : isHovered && !stripClass ? (
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 inset-x-[2px] z-0 rounded-[8px] bg-[#262626]" />
              ) : null}
              <span
                className={\`relative z-20 transition-colors duration-120 \${
                  isEndpoint ? "font-semibold text-[#141414]" : isInRange ? "font-medium text-[#E8E8E8]" : isHovered || isPreviewOnly ? "font-medium text-[#F0F0F0]" : "font-normal text-[#A8A8A8]"
                }\`}
              >
                {day}
              </span>
            </button>
          );
        })}
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveMessage}
      </span>
    </div>
  );
}`,
};
