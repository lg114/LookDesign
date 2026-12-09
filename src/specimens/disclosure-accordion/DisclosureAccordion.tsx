"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { springDamp, stepDt } from "@/lib/motion";

interface AccordionEntry {
  id: string;
  question: string;
  answer: string;
}

const ACCORDION_ITEMS: readonly AccordionEntry[] = [
  {
    id: "lookdesign",
    question: "What is LookDesign?",
    answer: "A curated bench of tactile UI specimens built to inspect and copy straight into code.",
  },
  {
    id: "self-contained",
    question: "Zero external CSS?",
    answer: "Every specimen ships self-contained with pure tonal tokens and spring physics in one file.",
  },
  {
    id: "accessible",
    question: "Accessible by default?",
    answer: "Native keyboard focus, synced ARIA states, and instant reduced-motion fallback.",
  },
] as const;

const DEFAULT_OPEN_ID = ACCORDION_ITEMS[0].id;

// Static initial heights keep React's inline style diff from clobbering live rAF values
const INITIAL_PANEL_HEIGHT: Record<string, string> = Object.fromEntries(
  ACCORDION_ITEMS.map((item) => [item.id, item.id === DEFAULT_OPEN_ID ? "auto" : "0px"])
);

const SPRING_STIFFNESS = 380;
const SPRING_DAMP = springDamp(SPRING_STIFFNESS, 0.88);

interface HeightSpring {
  val: number;
  vel: number;
  target: number;
  isAuto: boolean;
}

function makeInitialSprings(): Record<string, HeightSpring> {
  const map: Record<string, HeightSpring> = {};
  for (const item of ACCORDION_ITEMS) {
    const initiallyOpen = item.id === DEFAULT_OPEN_ID;
    map[item.id] = {
      val: 0,
      vel: 0,
      target: 0,
      isAuto: initiallyOpen,
    };
  }
  return map;
}

export function DisclosureAccordion({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const baseId = useId();
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [openId, setOpenId] = useState<string | null>(DEFAULT_OPEN_ID);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pressedId, setPressedId] = useState<string | null>(null);

  const panelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const contentRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const springsRef = useRef<Record<string, HeightSpring>>(makeInitialSprings());
  const wakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  const syncOpenTargets = useCallback((activeId: string | null) => {
    const springs = springsRef.current;

    for (const item of ACCORDION_ITEMS) {
      const sp = springs[item.id];
      const panelEl = panelRefs.current[item.id];
      const contentEl = contentRefs.current[item.id];
      if (!sp || !panelEl || !contentEl) continue;

      const measured = contentEl.offsetHeight;
      const shouldOpen = item.id === activeId;

      if (sp.isAuto) {
        sp.val = measured;
        sp.isAuto = false;
      }

      sp.target = shouldOpen ? measured : 0;

      if (reducedRef.current) {
        sp.val = sp.target;
        sp.vel = 0;
        sp.isAuto = shouldOpen;
        panelEl.style.height = shouldOpen ? "auto" : "0px";
      } else {
        panelEl.style.height = `${Math.max(0, sp.val).toFixed(2)}px`;
      }
    }

    if (!reducedRef.current) {
      wakeRef.current();
    }
  }, []);

  // Demand-driven 2nd-order damped spring height engine (interruptible, zero CSS dependency)
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const springs = springsRef.current;
      let anyMoving = false;

      for (const item of ACCORDION_ITEMS) {
        const sp = springs[item.id];
        const panelEl = panelRefs.current[item.id];
        const contentEl = contentRefs.current[item.id];
        if (!sp || !panelEl) continue;
        if (sp.isAuto) continue;

        if (sp.target > 0 && contentEl) {
          sp.target = contentEl.offsetHeight;
        }

        if (reducedRef.current) {
          sp.val = sp.target;
          sp.vel = 0;
          sp.isAuto = sp.target > 0;
          panelEl.style.height = sp.target > 0 ? "auto" : "0px";
          continue;
        }

        sp.vel += ((sp.target - sp.val) * SPRING_STIFFNESS - sp.vel * SPRING_DAMP) * dt;
        sp.val += sp.vel * dt;

        const done = Math.abs(sp.target - sp.val) < 0.25 && Math.abs(sp.vel) < 0.8;
        if (done) {
          sp.val = sp.target;
          sp.vel = 0;
          if (sp.target > 0) {
            sp.isAuto = true;
            panelEl.style.height = "auto";
          } else {
            sp.isAuto = false;
            panelEl.style.height = "0px";
          }
        } else {
          panelEl.style.height = `${Math.max(0, sp.val).toFixed(2)}px`;
          anyMoving = true;
        }
      }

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
  }, []);

  const hasMountedRef = useRef(false);
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    syncOpenTargets(openId);
  }, [openId, syncOpenTargets]);

  // Autonomous gallery choreography: cycle smoothly across cards before user takes control
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setOpenId(DEFAULT_OPEN_ID);
      }
      return;
    }

    let timerId: number | null = null;
    let index = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        index = (index + 1) % ACCORDION_ITEMS.length;
        setOpenId(ACCORDION_ITEMS[index].id);
        schedule(2000);
      }, delayMs);
    };

    schedule(900);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  const handleToggle = (itemId: string) => {
    if (!interactive) return;
    stopAutoDemo();
    setOpenId((prev) => (prev === itemId ? null : itemId));
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <div
        data-testid="disclosure-accordion"
        className="flex w-[276px] max-w-full flex-col gap-[8px]"
      >
        {ACCORDION_ITEMS.map((item) => {
          const isOpen = openId === item.id;
          const isHovered = interactive && hoveredId === item.id;
          const isPressed = interactive && pressedId === item.id;
          const panelId = `${baseId}-panel-${item.id}`;
          const triggerId = `${baseId}-trigger-${item.id}`;

          const surfaceBg = isOpen
            ? "#252525"
            : isHovered
              ? "#222222"
              : "#1D1D1D";

          const badgeBg = isOpen
            ? "#FAFAFA"
            : isHovered
              ? "#383838"
              : "#2C2C2C";

          const iconColor = isOpen
            ? "#141414"
            : isHovered
              ? "#FAFAFA"
              : "#A3A3A3";

          return (
            <div
              key={item.id}
              data-testid={`accordion-card-${item.id}`}
              data-open={isOpen ? "true" : "false"}
              className="overflow-hidden rounded-[14px] transition-[background-color] duration-200 ease-out motion-reduce:transition-none"
              style={{ backgroundColor: surfaceBg }}
            >
              <button
                id={triggerId}
                type="button"
                data-testid={`accordion-trigger-${item.id}`}
                disabled={!interactive}
                tabIndex={interactive ? 0 : -1}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onPointerEnter={(e) => {
                  if (interactive && e.pointerType !== "touch") setHoveredId(item.id);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType !== "touch") {
                    setHoveredId((cur) => (cur === item.id ? null : cur));
                    setPressedId((cur) => (cur === item.id ? null : cur));
                  }
                }}
                onPointerDown={() => {
                  if (interactive) setPressedId(item.id);
                }}
                onPointerUp={() => setPressedId(null)}
                onPointerCancel={() => setPressedId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggle(item.id);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-[14px] px-[15px] py-[12px] text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/40 ${
                  interactive ? "cursor-pointer" : "pointer-events-none"
                }`}
              >
                <span
                  className="min-w-0 flex-1 truncate text-[13px] leading-[1.35] font-medium tracking-[-0.015em] transition-colors duration-200 motion-reduce:transition-none"
                  style={{ color: isOpen || isHovered ? "#FAFAFA" : "#D8D8D8" }}
                >
                  {item.question}
                </span>

                <span
                  aria-hidden="true"
                  className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full transition-[background-color,transform] duration-200 ease-out motion-reduce:transition-none"
                  style={{
                    backgroundColor: badgeBg,
                    transform: isPressed ? "scale(0.9)" : isHovered && !isOpen ? "scale(1.04)" : "scale(1)",
                  }}
                >
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 10 10"
                    fill="none"
                    className="motion-reduce:!transition-none"
                    style={{
                      color: iconColor,
                      transform: isOpen ? "rotate(45deg)" : "rotate(0deg)",
                      transition:
                        "transform 280ms cubic-bezier(0.34, 1.45, 0.64, 1), color 180ms ease-out",
                    }}
                  >
                    <path
                      d="M5 1.5V8.5M1.5 5H8.5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </button>

              <div
                id={panelId}
                ref={(el) => {
                  panelRefs.current[item.id] = el;
                }}
                aria-labelledby={triggerId}
                aria-hidden={!isOpen}
                inert={!isOpen}
                className="overflow-hidden"
                style={{
                  height: INITIAL_PANEL_HEIGHT[item.id],
                  contain: "layout",
                }}
              >
                <div
                  ref={(el) => {
                    contentRefs.current[item.id] = el;
                  }}
                  className="px-[15px] pt-[1px] pb-[14px] pr-[44px]"
                >
                  <p
                    className="m-0 text-[12px] leading-[1.52] text-[#9A9A9A] motion-reduce:!transition-none"
                    style={{
                      opacity: isOpen ? 1 : 0,
                      transform: isOpen ? "translate3d(0px, 0px, 0)" : "translate3d(0px, -4px, 0)",
                      transition: isOpen
                        ? "opacity 220ms cubic-bezier(0.22, 1, 0.36, 1) 45ms, transform 260ms cubic-bezier(0.22, 1, 0.36, 1) 35ms"
                        : "opacity 110ms ease-out 0ms, transform 130ms ease-out 0ms",
                    }}
                  >
                    {item.answer}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
