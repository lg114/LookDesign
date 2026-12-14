import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone borderless horizontal Accordion Split Deck layout component where 3 flat dark-gray vertical panels dynamically reallocate horizontal space via synchronized 2nd-order springs (zero outer-width wobble), keeping a 14px micro icon optically anchored at a fixed 16px top-left inset so it stays visible and centered inside collapsed strips (making each panel recognizable without numbers) and never shifts when expanding, while fading in structured title/description copy inside a deck-adaptive container-query wrapper that never reflows during narrowing and cleanly truncates on narrow viewports. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing accordion/tab/bento primitives, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark surfaces (#282828 active / #222222 hover / #1C1C1C idle) or bind to my existing theme tokens, (b) whether active panel selection should be controlled (value + onChange) or uncontrolled (defaultValue), and (c) the panel count, dimensions, and icon/title/description slots for each panel. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless tonal hierarchy, zero strokes/highlights/shadows)
- Deck container: flex h-[168px] w-[264px] max-w-full items-stretch gap-[8px] with container-type: inline-size (total inner panel width 248px = 156px active + 46px + 46px).
- Each panel: relative min-w-0 overflow-hidden rounded-[14px] text-left, focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40.
- Pure flat tonal surfaces (no borders, no inner strokes/highlights, no drop shadows):
  - Active panel: #282828 (weight 156)
  - Inactive panel idle: #1C1C1C (weight 46)
  - Inactive panel desktop non-touch hover: #222222 with a subtle +7px anticipation breath (weight 53 while active yields to 149).
- Zero-shift optical top-left icon anchor (no numeric index labels): place each panel's 14px micro icon at absolute top-4 left-4 inside a flex h-[14px] w-[14px] items-center justify-center wrapper. Because 16px + 14px + 16px = 46px, the icon sits optically centered inside the collapsed strip and stays completely stationary when the panel expands. Keep icons always visible across all states with accessible contrast (>= 3:1): #8E8E8E idle, #A8A8A8 hover, smoothly brightening to #E5E5E5 when active.
- Choreographed content reveal & deck-adaptive anti-reflow guard: position expanded title/description at bottom-4 left-4 with width derived from the deck's inline container size — min(124px, max(0px, calc((100cqi - 16px) * 156 / 248 - 32px))) for a 3-panel deck (or generalized by panel count/weights). This yields the full 124px slot at 264px width, stays 100% constant during spring expand/collapse (zero line wrapping or ellipsis jitter), and shrinks proportionally under 264px so truncate ellipses appear cleanly instead of hard clipping:
  - Entering active: opacity 0 → 1 (220ms delay 85ms) & translateY 6px → 0 (280ms delay 65ms, cubic-bezier(0.22, 1, 0.36, 1)).
  - Exiting inactive: fast fade-out (100ms opacity, 140ms transform, 0ms delay) so content disappears cleanly before the strip narrows.

2. Synchronized 2nd-Order Spring Flex Engine (Zero Outer Wobble & React 19 StrictMode Safe)
- Drive each panel's flexGrow weight (keep only flexShrink: 1, flexBasis: "0%" in React's inline style) via a single demand-driven requestAnimationFrame loop (dt clamped <= 0.032s) with stiffness = 380 and damping = 2 * sqrt(380) * 0.78 (~30.4).
- Initialize el.style.flexGrow imperatively in useLayoutEffect before first paint (never set flexGrow in JSX style) so re-renders or StrictMode remounts never overwrite live rAF widths.
- Because flex-grow automatically normalizes across all panels inside the deck container, the outer deck width never jitters by even 0.1px while interior dividing seams glide with authentic spring overshoot.
- Sync the reduced-motion ref inside useEffect (never mutate refs during render), sleep the rAF loop when settled, and snap instantaneously to target weights whenever prefers-reduced-motion: reduce is active or toggled on.

3. Accessibility & Keyboard Navigation
- WAI-ARIA Radio Group pattern (since expanded details live inline inside each panel rather than in separate tabpanel containers): role="radiogroup" container, role="radio" buttons with aria-checked, descriptive aria-label ("Label — Description"), roving tabIndex (0 on active, -1 on inactive), and ArrowLeft / ArrowRight / ArrowUp / ArrowDown (wrapping), Home, End keyboard navigation.

4. Check
- Clicking any collapsed strip smoothly springs it open while the others compress cleanly without wobbling the outer edges; desktop hovering an inactive strip gently breathes it +7px wider; top-left micro icons remain visible in collapsed strips, brighten when active, and never jump horizontally; expanded copy fades out cleanly without reflow during collapse and truncates with ellipses on containers narrower than 264px; Arrow/Home/End keys work seamlessly.`,
  code: `"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface SplitPanelItem<T extends string = string> {
  id: T;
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
  const [reducedMotion, setReducedMotion] = useState(false);

  const panelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const springsRef = useRef<PanelSpring[]>(
    getTargetWeights(items.length, activeIndex, null).map((w) => ({
      val: w,
      vel: 0,
      target: w,
    }))
  );
  const wakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(false);

  const totalWeight = ACTIVE_WEIGHT + Math.max(0, items.length - 1) * IDLE_WEIGHT;
  const totalGapPx = Math.max(0, items.length - 1) * 8;
  const copyWidth = \`max(0px, calc((100cqi - \${totalGapPx}px) * \${ACTIVE_WEIGHT} / \${totalWeight} - 32px))\`;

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

  const snapSpringsToTargets = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < springs.length; i++) {
      springs[i].val = springs[i].target;
      springs[i].vel = 0;
    }
    applyPanelWidths();
  }, [applyPanelWidths]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    applyPanelWidths();
  }, [applyPanelWidths]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      snapSpringsToTargets();
    }
  }, [reducedMotion, snapSpringsToTargets]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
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

      if (anyMoving) rafId = requestAnimationFrame(tick);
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
  }, [applyPanelWidths]);

  useEffect(() => {
    const targets = getTargetWeights(items.length, activeIndex, hoveredIndex);
    if (springsRef.current.length !== items.length) {
      springsRef.current = targets.map((w) => ({ val: w, vel: 0, target: w }));
      applyPanelWidths();
      return;
    }

    for (let i = 0; i < springsRef.current.length; i++) {
      springsRef.current[i].target = targets[i];
    }

    if (reducedMotion) {
      snapSpringsToTargets();
      return;
    }

    wakeRef.current();
  }, [items.length, activeIndex, hoveredIndex, reducedMotion, applyPanelWidths, snapSpringsToTargets]);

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
      style={{ containerType: "inline-size" }}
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
            aria-label={panel.description ? \`\${panel.label} — \${panel.description}\` : panel.label}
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
              flexShrink: 1,
              flexBasis: "0%",
              backgroundColor: isActive ? "#282828" : isHovered ? "#222222" : "#1C1C1C",
            }}
          >
            {panel.icon ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-4 left-4 flex h-[14px] w-[14px] items-center justify-center transition-colors duration-200 motion-reduce:!transition-none"
                style={{
                  color: isActive ? "#E5E5E5" : isHovered ? "#A8A8A8" : "#8E8E8E",
                }}
              >
                {panel.icon}
              </span>
            ) : null}

            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-4 left-4 motion-reduce:!transition-none"
              style={{
                width: copyWidth,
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
