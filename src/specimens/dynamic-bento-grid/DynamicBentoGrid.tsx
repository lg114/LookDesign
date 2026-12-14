"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Flame, Footprints, HeartPulse, Moon, type LucideIcon } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, springDamp, stepDt } from "@/lib/motion";

interface BentoCell {
  id: string;
  index: string;
  label: string;
  metric: string;
  Icon: LucideIcon;
  row: 0 | 1;
  col: 0 | 1;
}

const CELLS: readonly BentoCell[] = [
  { id: "grid", index: "01", label: "Daily Steps", metric: "8,420", Icon: Footprints, row: 0, col: 0 },
  { id: "scale", index: "02", label: "Deep Sleep", metric: "7h 42m", Icon: Moon, row: 0, col: 1 },
  { id: "flow", index: "03", label: "Resting Rate", metric: "62 bpm", Icon: HeartPulse, row: 1, col: 0 },
  { id: "depth", index: "04", label: "Active Burn", metric: "420 kcal", Icon: Flame, row: 1, col: 1 },
] as const;

const ACTIVE_RATIO = 0.65;
const HOVER_NUDGE = 0.045;
const BENTO_K = 360;
const BENTO_DAMP = springDamp(BENTO_K, 0.78);

function getTargets(activeIdx: number, hoveredIdx: number | null) {
  const active = CELLS[activeIdx] ?? CELLS[0];
  let col1 = active.col === 0 ? ACTIVE_RATIO : 1 - ACTIVE_RATIO;
  let row1 = active.row === 0 ? ACTIVE_RATIO : 1 - ACTIVE_RATIO;

  if (hoveredIdx !== null && hoveredIdx !== activeIdx) {
    const h = CELLS[hoveredIdx];
    if (h) {
      if (h.col !== active.col) col1 += h.col === 0 ? HOVER_NUDGE : -HOVER_NUDGE;
      if (h.row !== active.row) row1 += h.row === 0 ? HOVER_NUDGE : -HOVER_NUDGE;
    }
  }
  return { col1, row1 };
}

export function DynamicBentoGrid({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const cellBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const wakeRef = useRef<() => void>(() => {});

  const phys = useRef({
    col1: ACTIVE_RATIO,
    colVel: 0,
    targetCol1: ACTIVE_RATIO,
    row1: ACTIVE_RATIO,
    rowVel: 0,
    targetRow1: ACTIVE_RATIO,
  });

  const applyTracks = useCallback(() => {
    const el = gridRef.current;
    if (!el) return;
    const c1 = clamp(phys.current.col1, 0.2, 0.8);
    const r1 = clamp(phys.current.row1, 0.2, 0.8);
    el.style.gridTemplateColumns = `${c1.toFixed(4)}fr ${(1 - c1).toFixed(4)}fr`;
    el.style.gridTemplateRows = `${r1.toFixed(4)}fr ${(1 - r1).toFixed(4)}fr`;
  }, []);

  // Synchronized 2D spring tracks (outer 252×196 box stays 100% locked with zero edge wobble)
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const p = phys.current;

      if (reducedRef.current) {
        p.col1 = p.targetCol1;
        p.row1 = p.targetRow1;
        p.colVel = p.rowVel = 0;
        applyTracks();
        lastTs = 0;
        return;
      }

      p.colVel += ((p.targetCol1 - p.col1) * BENTO_K - p.colVel * BENTO_DAMP) * dt;
      p.col1 += p.colVel * dt;

      p.rowVel += ((p.targetRow1 - p.row1) * BENTO_K - p.rowVel * BENTO_DAMP) * dt;
      p.row1 += p.rowVel * dt;

      const cDone = Math.abs(p.targetCol1 - p.col1) < 0.0008 && Math.abs(p.colVel) < 0.005;
      const rDone = Math.abs(p.targetRow1 - p.row1) < 0.0008 && Math.abs(p.rowVel) < 0.005;
      if (cDone) { p.col1 = p.targetCol1; p.colVel = 0; }
      if (rDone) { p.row1 = p.targetRow1; p.rowVel = 0; }

      applyTracks();
      if (!cDone || !rDone) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    applyTracks();
    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyTracks]);

  useEffect(() => {
    const { col1, row1 } = getTargets(activeIndex, interactive ? hoveredIndex : null);
    const p = phys.current;
    p.targetCol1 = col1;
    p.targetRow1 = row1;

    if (reducedRef.current) {
      p.col1 = col1;
      p.row1 = row1;
      p.colVel = p.rowVel = 0;
      applyTracks();
      return;
    }
    wakeRef.current();
  }, [activeIndex, hoveredIndex, interactive, applyTracks]);

  // Autonomous gallery choreography: clockwise sweep 01 -> 02 -> 04 -> 03 -> 01
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setActiveIndex(0);
      return;
    }
    const order = [0, 1, 3, 2] as const;
    let step = 0;
    let intervalId: number | null = null;
    const startTimer = window.setTimeout(() => {
      if (!document.hidden) {
        step = 1;
        setActiveIndex(order[step]);
      }
      intervalId = window.setInterval(() => {
        if (!document.hidden) {
          step = (step + 1) % order.length;
          setActiveIndex(order[step]);
        }
      }, 1750);
    }, 600);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl]);

  const selectCell = (idx: number, focus = false) => {
    const clamped = clamp(idx, 0, CELLS.length - 1);
    setActiveIndex(clamped);
    if (focus) cellBtnRefs.current[clamped]?.focus();
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <div
        ref={gridRef}
        role="radiogroup"
        aria-label="Dynamic bento grid"
        data-testid="dynamic-bento-grid"
        data-active-index={activeIndex}
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch") setHoveredIndex(null);
        }}
        className="grid h-[196px] w-[252px] max-w-full gap-[8px]"
        style={{
          gridTemplateColumns: `${ACTIVE_RATIO}fr ${1 - ACTIVE_RATIO}fr`,
          gridTemplateRows: `${ACTIVE_RATIO}fr ${1 - ACTIVE_RATIO}fr`,
        }}
      >
        {CELLS.map((cell, idx) => {
          const isActive = idx === activeIndex;
          const isHovered = hoveredIndex === idx && !isActive;
          const Icon = cell.Icon;

          return (
            <button
              key={cell.id}
              ref={(el) => {
                cellBtnRefs.current[idx] = el;
              }}
              type="button"
              role="radio"
              data-testid={`bento-cell-${cell.id}`}
              aria-checked={isActive}
              aria-label={`${cell.index} ${cell.label} ${cell.metric}`}
              disabled={!interactive}
              tabIndex={interactive ? (isActive ? 0 : -1) : -1}
              onPointerEnter={(e) => {
                if (interactive && e.pointerType !== "touch") setHoveredIndex(idx);
              }}
              onClick={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                stopAutoDemo();
                selectCell(idx);
              }}
              onKeyDown={(e) => {
                if (!interactive) return;
                let next: number | null = null;
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") next = cell.row * 2 + ((cell.col + 1) % 2);
                else if (e.key === "ArrowDown" || e.key === "ArrowUp") next = ((cell.row + 1) % 2) * 2 + cell.col;
                else if (e.key === "Home") next = 0;
                else if (e.key === "End") next = CELLS.length - 1;
                if (next !== null) {
                  e.preventDefault();
                  stopAutoDemo();
                  selectCell(next, true);
                }
              }}
              className={`relative min-h-0 min-w-0 overflow-hidden rounded-[14px] text-left transition-[background-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40 ${
                interactive ? "cursor-pointer" : "pointer-events-none"
              }`}
              style={{
                backgroundColor: isActive ? "#282828" : isHovered ? "#222222" : "#1C1C1C",
              }}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 left-3.5 text-[11px] leading-none font-medium tabular-nums transition-colors duration-200"
                style={{ color: isActive ? "#A3A3A3" : isHovered ? "#9A9A9A" : "#8E8E8E" }}
              >
                {cell.index}
              </span>

              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 right-3.5 transition-colors duration-200"
                style={{ color: isActive ? "#9A9A9A" : isHovered ? "#8E8E8E" : "#7A7A7A" }}
              >
                <Icon className="h-[13px] w-[13px]" strokeWidth={1.8} aria-hidden="true" />
              </span>

              {/* Fixed inner width (130px) prevents text wrap jitter while grid cell compresses */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-3.5 left-3.5 w-[130px] motion-reduce:!transition-none"
                style={{
                  opacity: isActive ? 1 : 0,
                  transform: isActive ? "translate3d(0px, 0px, 0)" : "translate3d(0px, 5px, 0)",
                  transition: isActive
                    ? "opacity 210ms cubic-bezier(0.22, 1, 0.36, 1) 75ms, transform 260ms cubic-bezier(0.22, 1, 0.36, 1) 55ms"
                    : "opacity 95ms ease-out 0ms, transform 125ms ease-out 0ms",
                }}
              >
                <div className="truncate text-[19px] leading-none font-semibold tracking-[-0.03em] text-[#FAFAFA] tabular-nums">
                  {cell.metric}
                </div>
                <div className="mt-[5px] truncate text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#949494]">
                  {cell.label}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
