import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone borderless horizontal Accordion Split Deck layout component where 3 flat dark-gray vertical panels dynamically reallocate horizontal space via synchronized 2nd-order springs (zero outer-width wobble), keeping index numbers optically anchored at a fixed 16px inset so they sit centered inside collapsed strips and never shift when expanding, while fading in structured title/description/icon slots inside a fixed-width wrapper so copy never reflows during narrowing. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing accordion/tab/bento primitives, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark surfaces (#282828 active / #222222 hover / #1C1C1C idle) or bind to my existing theme tokens, (b) whether active panel selection should be controlled (value + onChange) or uncontrolled (defaultValue), and (c) the panel count, dimensions, and optional slots (title / description / icon) to reveal when expanded. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless tonal hierarchy, zero strokes/shadows)
- Deck container: flex h-[168px] w-[264px] max-w-full items-stretch gap-[8px] (total inner panel width 248px = 156px active + 46px + 46px).
- Each panel: relative min-w-0 overflow-hidden rounded-[14px] text-left, focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40.
- Pure tonal surfaces (no borders, no drop shadows):
  - Active panel: #282828 (weight 156)
  - Inactive panel idle: #1C1C1C (weight 46)
  - Inactive panel desktop non-touch hover: #222222 with a subtle +7px anticipation breath (weight 53 while active yields to 149).
- Zero-shift optical index anchor: place each panel's index ("01", "02", "03") at absolute top-4 left-4 (16px inset, 11.5px font-medium tabular-nums, #A3A3A3 active / #9A9A9A hover / #8E8E8E idle). Because (46px - 14px) / 2 = 16px, the index sits optically centered inside the collapsed strip and stays completely stationary when the panel expands.
- Choreographed content reveal & anti-reflow guard: wrap expanded content inside a fixed-width container matching the active width minus insets (e.g. w-[124px] at bottom-4 left-4) plus optional top-4 right-4 micro icon so text never wraps or shifts while collapsing:
  - Entering active: opacity 0 → 1 (220ms delay 85ms) & translateY 6px → 0 (280ms delay 65ms, cubic-bezier(0.22, 1, 0.36, 1)).
  - Exiting inactive: fast fade-out (100ms opacity, 140ms transform, 0ms delay) so content disappears cleanly before the strip narrows.

2. Synchronized 2nd-Order Spring Flex Engine (Zero Outer Wobble)
- Drive each panel's flexGrow weight (flexShrink: 1, flexBasis: "0%") via a single demand-driven requestAnimationFrame loop (dt clamped <= 0.032s) with stiffness = 380 and damping = 2 * sqrt(380) * 0.78 (~30.4).
- Because flex-grow automatically normalizes across the 3 panels inside the fixed 264px container, the outer deck width never jitters by even 0.1px while interior dividing seams glide with authentic spring overshoot.
- Keep React's initial inline flexGrow constant after mount so re-renders never overwrite live rAF values; sleep the rAF loop when settled and snap instantaneously under prefers-reduced-motion: reduce.

3. Accessibility & Keyboard Navigation
- WAI-ARIA Radio Group pattern (since expanded details live inline inside each panel rather than in separate tabpanel containers): role="radiogroup" container, role="radio" buttons with aria-checked, roving tabIndex (0 on active, -1 on inactive), and ArrowLeft / ArrowRight / ArrowUp / ArrowDown (wrapping), Home, End keyboard navigation.

4. Check
- Clicking any collapsed strip smoothly springs it open while the others compress cleanly without wobbling the outer edges; desktop hovering an inactive strip gently breathes it +7px wider; index numbers never jump horizontally; expanded copy fades out cleanly without reflow before narrowing; Arrow/Home/End keys work seamlessly.`,
  code: `"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export interface SplitPanelItem<T extends string = string> {
  id: T;
  index: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
}

export interface AccordionSplitDeckProps<T extends string = string> {
  items: readonly SplitPanelItem<T>[];
  value?: T;
  defaultValue?: T;
  onChange?: (nextId: T) => void;
  ariaLabel?: string;
  className?: string;
}

const ACTIVE_WEIGHT = 156;
const IDLE_WEIGHT = 46;
const HOVER_BOOST = 7;

const SPLIT_STIFFNESS = 380;
const SPLIT_DAMP = 2 * Math.sqrt(SPLIT_STIFFNESS) * 0.78;

interface PanelSpring {
  val: number;
  vel: number;
  target: number;
}

function getTargetWeights(count: number, activeIndex: number, hoveredIndex: number | null): number[] {
  const hoveringInactive = hoveredIndex !== null && hoveredIndex !== activeIndex;
  return Array.from({ length: count }, (_, i) => {
    if (i === activeIndex) return hoveringInactive ? ACTIVE_WEIGHT - HOVER_BOOST : ACTIVE_WEIGHT;
    if (hoveringInactive && i === hoveredIndex) return IDLE_WEIGHT + HOVER_BOOST;
    return IDLE_WEIGHT;
  });
}

export function AccordionSplitDeck<T extends string = string>({
  items,
  value: controlledValue,
  defaultValue,
  onChange,
  ariaLabel = "Accordion split deck",
  className = "",
}: AccordionSplitDeckProps<T>) {
  const [internalValue, setInternalValue] = useState<T>(
    () => defaultValue ?? items[0]?.id
  );
  const currentValue = controlledValue !== undefined ? controlledValue : internalValue;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === currentValue)
  );
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const initialWeightsRef = useRef<number[]>(getTargetWeights(items.length, activeIndex, null));
  const panelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const springsRef = useRef<PanelSpring[]>(
    initialWeightsRef.current.map((w) => ({ val: w, vel: 0, target: w }))
  );
  const wakeRef = useRef<() => void>(() => {});

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const applyPanelWidths = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < items.length; i++) {
      const el = panelRefs.current[i];
      const sp = springs[i];
      if (el && sp) {
        el.style.flexGrow = Math.max(1, sp.val).toFixed(3);
      }
    }
  }, [items.length]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const springs = springsRef.current;
      const reduced = isReducedMotion();
      let anyMoving = false;

      for (let i = 0; i < springs.length; i++) {
        const sp = springs[i];
        if (reduced) {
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

      if (anyMoving) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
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

  useEffect(() => {
    const targets = getTargetWeights(items.length, activeIndex, hoveredIndex);
    const springs = springsRef.current;
    const reduced = isReducedMotion();

    for (let i = 0; i < springs.length; i++) {
      springs[i].target = targets[i];
      if (reduced) {
        springs[i].val = targets[i];
        springs[i].vel = 0;
      }
    }

    if (reduced) {
      applyPanelWidths();
      return;
    }

    wakeRef.current();
  }, [items.length, activeIndex, hoveredIndex, applyPanelWidths]);

  const selectIndex = (nextIndex: number, focusPanel = false) => {
    const clamped = Math.max(0, Math.min(items.length - 1, nextIndex));
    if (focusPanel) panelRefs.current[clamped]?.focus();
    const nextItem = items[clamped];
    if (!nextItem || nextItem.id === currentValue) return;
    if (controlledValue === undefined) setInternalValue(nextItem.id);
    onChange?.(nextItem.id);
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") setHoveredIndex(null);
      }}
      className={\`flex h-[168px] w-[264px] max-w-full items-stretch gap-[8px] select-none \${className}\`}
    >
      {items.map((panel, index) => {
        const isActive = index === activeIndex;
        const isHovered = hoveredIndex === index && !isActive;

        return (
          <button
            key={panel.id}
            ref={(el) => {
              panelRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={panel.description ? \`\${panel.index} \${panel.label} — \${panel.description}\` : \`\${panel.index} \${panel.label}\`}
            tabIndex={isActive ? 0 : -1}
            onPointerEnter={(e) => {
              if (e.pointerType !== "touch") setHoveredIndex(index);
            }}
            onClick={() => selectIndex(index)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                selectIndex((activeIndex + 1) % items.length, true);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                selectIndex((activeIndex - 1 + items.length) % items.length, true);
              } else if (e.key === "Home") {
                e.preventDefault();
                selectIndex(0, true);
              } else if (e.key === "End") {
                e.preventDefault();
                selectIndex(items.length - 1, true);
              }
            }}
            className="relative min-w-0 cursor-pointer overflow-hidden rounded-[14px] text-left transition-[background-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40"
            style={{
              flexGrow: initialWeightsRef.current[index] ?? IDLE_WEIGHT,
              flexShrink: 1,
              flexBasis: "0%",
              backgroundColor: isActive ? "#282828" : isHovered ? "#222222" : "#1C1C1C",
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-4 left-4 text-[11.5px] leading-none font-medium tabular-nums transition-colors duration-200"
              style={{
                color: isActive ? "#A3A3A3" : isHovered ? "#9A9A9A" : "#8E8E8E",
              }}
            >
              {panel.index}
            </span>

            {panel.icon ? (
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
                {panel.icon}
              </span>
            ) : null}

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
              {panel.description ? (
                <p className="mt-[6px] truncate text-[11px] leading-none text-[#969696]">
                  {panel.description}
                </p>
              ) : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}`,
};
