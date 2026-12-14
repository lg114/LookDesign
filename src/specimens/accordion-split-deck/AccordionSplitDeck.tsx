"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CloudRain, Headphones, Moon, type LucideIcon } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, springDamp, stepDt } from "@/lib/motion";

interface SplitPanelItem {
  id: string;
  label: string;
  description: string;
  Icon: LucideIcon;
}

const PANELS: readonly SplitPanelItem[] = [
  {
    id: "design",
    label: "Focus",
    description: "Soft binaural flow",
    Icon: Headphones,
  },
  {
    id: "motion",
    label: "Rain",
    description: "Window drizzle",
    Icon: CloudRain,
  },
  {
    id: "layout",
    label: "Night",
    description: "Warm ambient drift",
    Icon: Moon,
  },
] as const;

const ACTIVE_WEIGHT = 156;
const IDLE_WEIGHT = 46;
const HOVER_BOOST = 7;

const TOTAL_WEIGHT = ACTIVE_WEIGHT + (PANELS.length - 1) * IDLE_WEIGHT;
const TOTAL_GAP_PX = (PANELS.length - 1) * 8;
const COPY_WIDTH = `min(124px, max(0px, calc((100cqi - ${TOTAL_GAP_PX}px) * ${ACTIVE_WEIGHT} / ${TOTAL_WEIGHT} - 32px)))`;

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

  const snapSpringsToTargets = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < springs.length; i++) {
      springs[i].val = springs[i].target;
      springs[i].vel = 0;
    }
    applyPanelWidths();
  }, [applyPanelWidths]);

  // Initialize panel flex-grow imperatively before first paint so React never overwrites live rAF values
  useLayoutEffect(() => {
    applyPanelWidths();
  }, [applyPanelWidths]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and snap widths immediately when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      snapSpringsToTargets();
    }
  }, [reducedMotion, snapSpringsToTargets]);

  // Reset hover state cleanly whenever interactivity turns off
  useEffect(() => {
    if (!interactive) {
      setHoveredIndex(null);
    }
  }, [interactive]);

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
    }

    if (reducedMotion) {
      snapSpringsToTargets();
      return;
    }

    wakeRef.current();
  }, [activeIndex, hoveredIndex, interactive, reducedMotion, snapSpringsToTargets]);

  // Autonomous gallery showcase: Focus -> Rain -> Night -> Focus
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
        style={{ containerType: "inline-size" }}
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
              aria-label={`${panel.label} — ${panel.description}`}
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
                flexShrink: 1,
                flexBasis: "0%",
                backgroundColor: isActive ? "#282828" : isHovered ? "#222222" : "#1C1C1C",
              }}
            >
              {/* 14px micro icon sits at exact 16px inset so it centers optically inside the 46px strip (16 + 14 + 16) & stays anchored on expand */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-4 left-4 flex h-[14px] w-[14px] items-center justify-center transition-colors duration-200 motion-reduce:!transition-none"
                style={{
                  color: isActive ? "#E5E5E5" : isHovered ? "#A8A8A8" : "#8E8E8E",
                }}
              >
                <Icon className="h-[14px] w-[14px]" strokeWidth={1.8} aria-hidden="true" />
              </span>

              {/* Deck-relative width stays constant during expand/collapse (zero reflow) while adapting cleanly for <264px containers */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-4 left-4 motion-reduce:!transition-none"
                style={{
                  width: COPY_WIDTH,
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
