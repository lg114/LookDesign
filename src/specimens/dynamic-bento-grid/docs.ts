import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone borderless 2×2 Dynamic Bento Grid layout component where clicking any cell simultaneously springs both its row height and column width to 65% of the fixed container via synchronized 2nd-order fractional grid-track springs (zero outer-dimension wobble), keeping compact indices & optional micro icons visible in compressed corners while choreographing optional metric/title content inside a fixed-width wrapper so copy never reflows during compression. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing grid/bento layouts, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark surfaces (#282828 active / #222222 hover / #1C1C1C idle) or bind to my existing theme tokens, (b) the 4 cell titles, optional metric/icon slots, and container dimensions, and (c) whether selection should be controlled (value + onChange) or uncontrolled (defaultValue). Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless tonal hierarchy, zero strokes/shadows)
- Outer grid: grid h-[196px] w-[252px] max-w-full gap-[8px], zero 1px borders or shadows.
- Cells: relative min-h-0 min-w-0 overflow-hidden rounded-[14px], #282828 active, #222222 desktop non-touch hover, #1C1C1C idle.
- Corner header: index ("01"–"04") at top-3.5 left-3.5 (11px font-medium tabular-nums, #A3A3A3 active / #9A9A9A hover / #8E8E8E idle) paired with optional 13px micro icon at top-3.5 right-3.5 (#9A9A9A active / #8E8E8E hover / #7A7A7A idle).
- Expanded primary slot & anti-reflow guard: wrap primary metric/label content in a fixed-width container (e.g. w-[130px] at bottom-3.5 left-3.5) fading in after opening (210ms delay 75ms) and exiting fast (95ms, 0ms delay) before the quadrant compresses.

2. Synchronized 2D Fractional Track Spring Engine (Zero Outer Wobble)
- Drive two normalized scalar springs col1 and row1 (stiffness = 360, damping = 2 * sqrt(360) * 0.78) in a single demand-driven rAF loop and apply gridTemplateColumns = "<col1>fr <1-col1>fr" and gridTemplateRows = "<row1>fr <1-row1>fr" directly on the container ref.
- Active cell targets 0.65fr along both axes; hovering an inactive cell applies a subtle 0.045fr anticipation nudge along any differing axis.
- Snap instantaneously under prefers-reduced-motion: reduce.

3. Accessibility & 2D Keyboard Navigation
- WAI-ARIA Radio Group pattern (role="radiogroup" + role="radio" with aria-checked and roving tabIndex) with 2D arrow support (ArrowLeft/ArrowRight toggle column, ArrowUp/ArrowDown toggle row, Home/End jump to first/last).

4. Check
- Clicking any quadrant smoothly springs both dividing seams at once without jittering the outer box; desktop hover subtly breathes the hovered quadrant; expanded metric/label content fades cleanly without line-wrap reflow or clipping.`,
  code: `"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export interface BentoCellItem {
  id: string;
  index: string;
  label: string;
  metric?: string;
  icon?: React.ReactNode;
}

export interface DynamicBentoGridProps {
  /** Exactly 4 cells rendered in a 2×2 matrix */
  items?: readonly [BentoCellItem, BentoCellItem, BentoCellItem, BentoCellItem];
  defaultIndex?: number;
  onChange?: (index: number) => void;
  ariaLabel?: string;
  className?: string;
}

const DEFAULT_ITEMS: readonly [BentoCellItem, BentoCellItem, BentoCellItem, BentoCellItem] = [
  { id: "steps", index: "01", label: "Daily Steps", metric: "8,420" },
  { id: "sleep", index: "02", label: "Deep Sleep", metric: "7h 42m" },
  { id: "pulse", index: "03", label: "Resting Rate", metric: "62 bpm" },
  { id: "burn", index: "04", label: "Active Burn", metric: "420 kcal" },
];

const ACTIVE_RATIO = 0.65;
const HOVER_NUDGE = 0.045;
const BENTO_K = 360;
const BENTO_DAMP = 2 * Math.sqrt(BENTO_K) * 0.78;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

function getTargets(activeIdx: number, hoveredIdx: number | null) {
  const activeCol = activeIdx % 2;
  const activeRow = Math.floor(activeIdx / 2);
  let col1 = activeCol === 0 ? ACTIVE_RATIO : 1 - ACTIVE_RATIO;
  let row1 = activeRow === 0 ? ACTIVE_RATIO : 1 - ACTIVE_RATIO;

  if (hoveredIdx !== null && hoveredIdx !== activeIdx) {
    const hCol = hoveredIdx % 2;
    const hRow = Math.floor(hoveredIdx / 2);
    if (hCol !== activeCol) col1 += hCol === 0 ? HOVER_NUDGE : -HOVER_NUDGE;
    if (hRow !== activeRow) row1 += hRow === 0 ? HOVER_NUDGE : -HOVER_NUDGE;
  }
  return { col1, row1 };
}

export function DynamicBentoGrid({
  items = DEFAULT_ITEMS,
  defaultIndex = 0,
  onChange,
  ariaLabel = "Dynamic bento grid",
  className = "",
}: DynamicBentoGridProps) {
  const initialIdx = clamp(defaultIndex, 0, 3);
  const initialTargets = getTargets(initialIdx, null);
  const initialTargetsRef = useRef(initialTargets);

  const [activeIndex, setActiveIndex] = useState(initialIdx);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const cellBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const wakeRef = useRef<() => void>(() => {});
  const phys = useRef({
    col1: initialTargets.col1,
    colVel: 0,
    targetCol1: initialTargets.col1,
    row1: initialTargets.row1,
    rowVel: 0,
    targetRow1: initialTargets.row1,
  });

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const applyTracks = useCallback(() => {
    const el = gridRef.current;
    if (!el) return;
    const c1 = clamp(phys.current.col1, 0.2, 0.8);
    const r1 = clamp(phys.current.row1, 0.2, 0.8);
    el.style.gridTemplateColumns = \`\${c1.toFixed(4)}fr \${(1 - c1).toFixed(4)}fr\`;
    el.style.gridTemplateRows = \`\${r1.toFixed(4)}fr \${(1 - r1).toFixed(4)}fr\`;
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;

      if (isReducedMotion()) {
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
    const { col1, row1 } = getTargets(activeIndex, hoveredIndex);
    const p = phys.current;
    p.targetCol1 = col1;
    p.targetRow1 = row1;

    if (isReducedMotion()) {
      p.col1 = col1;
      p.row1 = row1;
      p.colVel = p.rowVel = 0;
      applyTracks();
      return;
    }
    wakeRef.current();
  }, [activeIndex, hoveredIndex, applyTracks]);

  const selectCell = (idx: number, focus = false) => {
    const clamped = clamp(idx, 0, 3);
    setActiveIndex(clamped);
    onChange?.(clamped);
    if (focus) cellBtnRefs.current[clamped]?.focus();
  };

  return (
    <div
      ref={gridRef}
      role="radiogroup"
      aria-label={ariaLabel}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") setHoveredIndex(null);
      }}
      className={\`grid h-[196px] w-[252px] max-w-full gap-[8px] select-none \${className}\`}
      style={{
        gridTemplateColumns: \`\${initialTargetsRef.current.col1}fr \${1 - initialTargetsRef.current.col1}fr\`,
        gridTemplateRows: \`\${initialTargetsRef.current.row1}fr \${1 - initialTargetsRef.current.row1}fr\`,
      }}
    >
      {items.map((cell, idx) => {
        const isActive = idx === activeIndex;
        const isHovered = hoveredIndex === idx && !isActive;
        const row = Math.floor(idx / 2);
        const col = idx % 2;

        return (
          <button
            key={cell.id}
            ref={(el) => {
              cellBtnRefs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={cell.metric ? \`\${cell.index} \${cell.label} \${cell.metric}\` : \`\${cell.index} \${cell.label}\`}
            tabIndex={isActive ? 0 : -1}
            onPointerEnter={(e) => {
              if (e.pointerType !== "touch") setHoveredIndex(idx);
            }}
            onClick={() => selectCell(idx)}
            onKeyDown={(e) => {
              let next: number | null = null;
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") next = row * 2 + ((col + 1) % 2);
              else if (e.key === "ArrowDown" || e.key === "ArrowUp") next = ((row + 1) % 2) * 2 + col;
              else if (e.key === "Home") next = 0;
              else if (e.key === "End") next = 3;
              if (next !== null) {
                e.preventDefault();
                selectCell(next, true);
              }
            }}
            className="relative min-h-0 min-w-0 cursor-pointer overflow-hidden rounded-[14px] text-left transition-[background-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40"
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

            {cell.icon ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 right-3.5 transition-colors duration-200"
                style={{ color: isActive ? "#9A9A9A" : isHovered ? "#8E8E8E" : "#7A7A7A" }}
              >
                {cell.icon}
              </span>
            ) : null}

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
              {cell.metric ? (
                <>
                  <div className="truncate text-[19px] leading-none font-semibold tracking-[-0.03em] text-[#FAFAFA] tabular-nums">
                    {cell.metric}
                  </div>
                  <div className="mt-[5px] truncate text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#949494]">
                    {cell.label}
                  </div>
                </>
              ) : (
                <div className="truncate text-[14px] leading-none font-medium tracking-[-0.02em] text-[#FAFAFA]">
                  {cell.label}
                </div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}`,
};
