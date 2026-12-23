"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Flame, Footprints, HeartPulse, Moon } from "lucide-react";

export interface BentoCellItem {
  id: string;
  label: string;
  metric?: string;
  icon?: React.ReactNode;
}

export interface DynamicBentoGridProps {
  /** Exactly 4 cells rendered in a 2×2 matrix */
  items?: readonly [BentoCellItem, BentoCellItem, BentoCellItem, BentoCellItem];
  value?: number;
  defaultIndex?: number;
  onChange?: (index: number) => void;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_ITEMS: readonly [BentoCellItem, BentoCellItem, BentoCellItem, BentoCellItem] = [
  {
    id: "grid",
    label: "Daily Steps",
    metric: "8,420",
    icon: <Footprints className="h-[14px] w-[14px]" strokeWidth={1.8} aria-hidden="true" />,
  },
  {
    id: "scale",
    label: "Deep Sleep",
    metric: "7h 42m",
    icon: <Moon className="h-[14px] w-[14px]" strokeWidth={1.8} aria-hidden="true" />,
  },
  {
    id: "flow",
    label: "Resting Rate",
    metric: "62 bpm",
    icon: <HeartPulse className="h-[14px] w-[14px]" strokeWidth={1.8} aria-hidden="true" />,
  },
  {
    id: "depth",
    label: "Active Burn",
    metric: "420 kcal",
    icon: <Flame className="h-[14px] w-[14px]" strokeWidth={1.8} aria-hidden="true" />,
  },
];

const ACTIVE_RATIO = 0.65;
const HOVER_NUDGE = 0.045;
const GRID_GAP_PX = 8;
const CELL_INSET_X_PX = 28;
const RAW_CONTENT_WIDTH = `max(0px, calc((100cqi - ${GRID_GAP_PX}px) * ${ACTIVE_RATIO} - ${CELL_INSET_X_PX}px))`;

const BENTO_K = 360;
const BENTO_DAMP = 2 * Math.sqrt(BENTO_K) * 0.78;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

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
  items,
  value: controlledValue,
  defaultIndex = 0,
  onChange,
  ariaLabel = "Dynamic bento grid",
  disabled = false,
  className = "",
}: DynamicBentoGridProps) {
  const resolvedItems = items ?? DEFAULT_ITEMS;
  const [internalIndex, setInternalIndex] = useState(clamp(defaultIndex, 0, 3));
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const activeIndex = clamp(controlledValue !== undefined ? controlledValue : internalIndex, 0, 3);
  const contentWidth = items ? RAW_CONTENT_WIDTH : `min(130px, ${RAW_CONTENT_WIDTH})`;

  const gridRef = useRef<HTMLDivElement | null>(null);
  const cellBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const reducedRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});
  const initTargets = getTargets(activeIndex, null);
  const phys = useRef({
    col1: initTargets.col1,
    colVel: 0,
    targetCol1: initTargets.col1,
    row1: initTargets.row1,
    rowVel: 0,
    targetRow1: initTargets.row1,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (disabled) setHoveredIndex(null);
  }, [disabled]);

  const applyTracks = useCallback(() => {
    const el = gridRef.current;
    if (!el) return;
    const c1 = clamp(phys.current.col1, 0.2, 0.8);
    const r1 = clamp(phys.current.row1, 0.2, 0.8);
    el.style.gridTemplateColumns = `${c1.toFixed(4)}fr ${(1 - c1).toFixed(4)}fr`;
    el.style.gridTemplateRows = `${r1.toFixed(4)}fr ${(1 - r1).toFixed(4)}fr`;
  }, []);

  const snapTracksToTargets = useCallback(() => {
    phys.current.col1 = phys.current.targetCol1;
    phys.current.row1 = phys.current.targetRow1;
    phys.current.colVel = 0;
    phys.current.rowVel = 0;
    applyTracks();
  }, [applyTracks]);

  useLayoutEffect(() => {
    applyTracks();
  }, [applyTracks]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) snapTracksToTargets();
  }, [reducedMotion, snapTracksToTargets]);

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
      if (cDone) {
        p.col1 = p.targetCol1;
        p.colVel = 0;
      }
      if (rDone) {
        p.row1 = p.targetRow1;
        p.rowVel = 0;
      }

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

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyTracks]);

  useEffect(() => {
    const { col1, row1 } = getTargets(activeIndex, disabled ? null : hoveredIndex);
    phys.current.targetCol1 = col1;
    phys.current.targetRow1 = row1;

    if (reducedMotion) {
      snapTracksToTargets();
      return;
    }
    wakeRef.current();
  }, [activeIndex, hoveredIndex, disabled, reducedMotion, snapTracksToTargets]);

  const selectCell = (idx: number, focus = false) => {
    if (disabled) return;
    const clamped = clamp(idx, 0, 3);
    if (controlledValue === undefined) setInternalIndex(clamped);
    onChange?.(clamped);
    if (focus) cellBtnRefs.current[clamped]?.focus();
  };

  return (
    <div
      ref={gridRef}
      role="radiogroup"
      aria-label={ariaLabel}
      data-testid="dynamic-bento-grid"
      data-active-index={activeIndex}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") setHoveredIndex(null);
      }}
      className={`grid h-[196px] w-[252px] max-w-full grid-cols-[0.65fr_0.35fr] grid-rows-[0.65fr_0.35fr] gap-[8px] select-none ${className}`}
      style={{ containerType: "inline-size" }}
    >
      {resolvedItems.map((cell, idx) => {
        const isActive = idx === activeIndex;
        const isHovered = !disabled && hoveredIndex === idx && !isActive;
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
            data-testid={`bento-cell-${cell.id}`}
            aria-checked={isActive}
            aria-label={cell.metric ? `${cell.label}, ${cell.metric}` : cell.label}
            disabled={disabled}
            tabIndex={disabled ? -1 : isActive ? 0 : -1}
            onPointerEnter={(e) => {
              if (!disabled && e.pointerType !== "touch") setHoveredIndex(idx);
            }}
            onClick={(e) => {
              if (disabled) return;
              e.stopPropagation();
              selectCell(idx);
            }}
            onKeyDown={(e) => {
              if (disabled) return;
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
            className={`relative min-h-0 min-w-0 overflow-hidden rounded-[14px] text-left transition-[background-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 ${
              disabled ? "pointer-events-none" : "cursor-pointer"
            } ${
              isActive
                ? "bg-[#E5E5E5] dark:bg-[#282828]"
                : isHovered
                  ? "bg-[#ECECEC] dark:bg-[#222222]"
                  : "bg-[#F4F4F4] dark:bg-[#1C1C1C]"
            }`}
          >
            {cell.icon ? (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-3.5 left-3.5 flex h-[14px] w-[14px] items-center justify-center transition-colors duration-200 motion-reduce:!transition-none ${
                  isActive
                    ? "text-[#141414] dark:text-[#E5E5E5]"
                    : isHovered
                      ? "text-[#525252] dark:text-[#A3A3A3]"
                      : "text-[#737373] dark:text-[#8E8E8E]"
                }`}
              >
                {cell.icon}
              </span>
            ) : null}

            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3.5 left-3.5 motion-reduce:!transition-none"
              style={{
                width: contentWidth,
                opacity: isActive ? 1 : 0,
                transform: isActive ? "translate(0px, 0px)" : "translate(0px, 5px)",
                transition: isActive
                  ? "opacity 210ms cubic-bezier(0.22, 1, 0.36, 1) 75ms, transform 260ms cubic-bezier(0.22, 1, 0.36, 1) 55ms"
                  : "opacity 95ms ease-out 0ms, transform 125ms ease-out 0ms",
              }}
            >
              {cell.metric ? (
                <>
                  <div className="truncate text-[19px] leading-none font-semibold tracking-[-0.03em] text-[#141414] dark:text-[#FAFAFA] tabular-nums">
                    {cell.metric}
                  </div>
                  <div className="mt-[5px] truncate text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#666666] dark:text-[#949494]">
                    {cell.label}
                  </div>
                </>
              ) : (
                <div className="truncate text-[14px] leading-none font-medium tracking-[-0.02em] text-[#141414] dark:text-[#FAFAFA]">
                  {cell.label}
                </div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
