"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CloudRain, Headphones, Moon, type LucideIcon } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, springDamp, stepDt } from "@/lib/motion";

interface SplitPanelItem {
  id: string;
  index: string;
  label: string;
  description: string;
  Icon: LucideIcon;
}

const PANELS: readonly SplitPanelItem[] = [
  {
    id: "design",
    index: "01",
    label: "Focus",
    description: "Soft binaural flow",
    Icon: Headphones,
  },
  {
    id: "motion",
    index: "02",
    label: "Rain",
    description: "Window drizzle",
    Icon: CloudRain,
  },
  {
    id: "layout",
    index: "03",
    label: "Night",
    description: "Warm ambient drift",
    Icon: Moon,
  },
] as const;

const ACTIVE_WEIGHT = 156;
const IDLE_WEIGHT = 46;
const HOVER_BOOST = 7;

const SPLIT_STIFFNESS = 380;
const SPLIT_DAMP = springDamp(SPLIT_STIFFNESS, 0.78);

interface PanelSpring {
  val: number;
  vel: number;
  target: number;
}

function getTargetWeights(activeIndex: number, hoveredIndex: number | null): number[] {
  const hoveringInactive = hoveredIndex !== null && hoveredIndex !== activeIndex;
  return PANELS.map((_, i) => {
    if (i === activeIndex) return hoveringInactive ? ACTIVE_WEIGHT - HOVER_BOOST : ACTIVE_WEIGHT;
    if (hoveringInactive && i === hoveredIndex) return IDLE_WEIGHT + HOVER_BOOST;
    return IDLE_WEIGHT;
  });
}

function makeInitialSprings(): PanelSpring[] {
  return getTargetWeights(0, null).map((w) => ({ val: w, vel: 0, target: w }));
}

const INITIAL_WEIGHTS: readonly number[] = getTargetWeights(0, null);

export function AccordionSplitDeck({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const panelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const springsRef = useRef<PanelSpring[]>(makeInitialSprings());
  const wakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  // Apply normalized flex-grow weights so outer 264px width stays 100% locked with zero edge wobble
  const applyPanelWidths = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < PANELS.length; i++) {
      const el = panelRefs.current[i];
      const sp = springs[i];
      if (el && sp) {
        el.style.flexGrow = Math.max(1, sp.val).toFixed(3);
      }
    }
  }, []);

  // Demand-driven 2nd-order spring loop across all 3 panels
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const springs = springsRef.current;
      let anyMoving = false;

      for (let i = 0; i < springs.length; i++) {
        const sp = springs[i];
        if (reducedRef.current) {
          sp.val = sp.target;
          sp.vel = 0;
          continue;
        }

        sp.vel += ((sp.target - sp.val) * SPLIT_STIFFNESS - sp.vel * SPLIT_DAMP) * dt;
        sp.val += sp.vel * dt;

        const done = Math.abs(sp.target - sp.val) < 0.08 && Math.abs(sp.vel) < 0.25;
        if (done) {
          sp.val = sp.target;
          sp.vel = 0;
        } else {
          anyMoving = true;
        }
      }

      applyPanelWidths();

      if (anyMoving) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    applyPanelWidths();

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyPanelWidths]);

  // Sync spring targets when active panel or desktop hover changes
  useEffect(() => {
    const targets = getTargetWeights(activeIndex, interactive ? hoveredIndex : null);
    const springs = springsRef.current;

    for (let i = 0; i < springs.length; i++) {
      springs[i].target = targets[i];
      if (reducedRef.current) {
        springs[i].val = targets[i];
        springs[i].vel = 0;
      }
    }

    if (reducedRef.current) {
      applyPanelWidths();
      return;
    }

    wakeRef.current();
  }, [activeIndex, hoveredIndex, interactive, applyPanelWidths]);

  // Autonomous gallery showcase: 01 -> 02 -> 03 -> 01
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setActiveIndex(0);
      return;
    }

    let intervalId: number | null = null;
    const startTimer = window.setTimeout(() => {
      if (!document.hidden) setActiveIndex(1);
      intervalId = window.setInterval(() => {
        if (!document.hidden) {
          setActiveIndex((prev) => (prev + 1) % PANELS.length);
        }
      }, 1800);
    }, 550);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl]);

  const selectPanel = (nextIndex: number, focusPanel = false) => {
    const clamped = clamp(nextIndex, 0, PANELS.length - 1);
    setActiveIndex(clamped);
    if (focusPanel) panelRefs.current[clamped]?.focus();
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <div
        role="radiogroup"
        aria-label="Accordion split deck"
        data-testid="accordion-split-deck"
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch") setHoveredIndex(null);
        }}
        className="flex h-[168px] w-[264px] max-w-full items-stretch gap-[8px]"
      >
        {PANELS.map((panel, index) => {
          const isActive = index === activeIndex;
          const isHovered = interactive && hoveredIndex === index && !isActive;
          const Icon = panel.Icon;

          return (
            <button
              key={panel.id}
              ref={(el) => {
                panelRefs.current[index] = el;
              }}
              type="button"
              role="radio"
              data-testid={`split-panel-${panel.id}`}
              aria-checked={isActive}
              aria-label={`${panel.index} ${panel.label} — ${panel.description}`}
              tabIndex={interactive ? (isActive ? 0 : -1) : -1}
              disabled={!interactive}
              onPointerEnter={(e) => {
                if (interactive && e.pointerType !== "touch") setHoveredIndex(index);
              }}
              onClick={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                stopAutoDemo();
                selectPanel(index);
              }}
              onKeyDown={(e) => {
                if (!interactive) return;
                if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                  e.preventDefault();
                  stopAutoDemo();
                  selectPanel((activeIndex + 1) % PANELS.length, true);
                } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                  e.preventDefault();
                  stopAutoDemo();
                  selectPanel((activeIndex - 1 + PANELS.length) % PANELS.length, true);
                } else if (e.key === "Home") {
                  e.preventDefault();
                  stopAutoDemo();
                  selectPanel(0, true);
                } else if (e.key === "End") {
                  e.preventDefault();
                  stopAutoDemo();
                  selectPanel(PANELS.length - 1, true);
                }
              }}
              className={`relative min-w-0 overflow-hidden rounded-[14px] text-left transition-[background-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40 ${
                interactive ? "cursor-pointer" : "pointer-events-none"
              }`}
              style={{
                flexGrow: INITIAL_WEIGHTS[index],
                flexShrink: 1,
                flexBasis: "0%",
                backgroundColor: isActive ? "#282828" : isHovered ? "#222222" : "#1C1C1C",
              }}
            >
              {/* Index sits at exact 16px inset so it centers optically inside the 46px strip & never shifts on expand */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-4 left-4 text-[11.5px] leading-none font-medium tabular-nums transition-colors duration-200"
                style={{
                  color: isActive ? "#A3A3A3" : isHovered ? "#9A9A9A" : "#8E8E8E",
                }}
              >
                {panel.index}
              </span>

              {/* Top-right micro icon fades in cleanly once expanded */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-[15px] right-4 text-[#888888] motion-reduce:!transition-none"
                style={{
                  opacity: isActive ? 1 : 0,
                  transform: isActive ? "scale(1)" : "scale(0.8)",
                  transition: isActive
                    ? "opacity 200ms cubic-bezier(0.22, 1, 0.36, 1) 95ms, transform 240ms cubic-bezier(0.22, 1, 0.36, 1) 80ms"
                    : "opacity 90ms ease-out 0ms, transform 120ms ease-out 0ms",
                }}
              >
                <Icon className="h-[13.5px] w-[13.5px]" strokeWidth={1.8} aria-hidden="true" />
              </span>

              {/* Fixed inner width (124px) prevents text reflow while panel width narrows */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-4 left-4 w-[124px] motion-reduce:!transition-none"
                style={{
                  opacity: isActive ? 1 : 0,
                  transform: isActive ? "translate3d(0px, 0px, 0)" : "translate3d(0px, 6px, 0)",
                  transition: isActive
                    ? "opacity 220ms cubic-bezier(0.22, 1, 0.36, 1) 85ms, transform 280ms cubic-bezier(0.22, 1, 0.36, 1) 65ms"
                    : "opacity 100ms ease-out 0ms, transform 140ms ease-out 0ms",
                }}
              >
                <div className="truncate text-[15px] leading-none font-medium tracking-[-0.02em] text-[#FAFAFA]">
                  {panel.label}
                </div>
                <p className="mt-[6px] truncate text-[11px] leading-none text-[#969696]">
                  {panel.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
