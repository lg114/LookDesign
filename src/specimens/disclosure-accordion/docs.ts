import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone borderless FAQ Disclosure Accordion component made of stacked dark-gray rounded cards where each card expands smoothly to its intrinsic content height via an interruptible 2nd-order spring (zero hardcoded max-height), while its right-hand circular toggle morphs from a muted dark "+" into a crisp high-contrast white "×" via a single 45° detent rotation. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing accordion/disclosure primitives, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark surfaces (#1D1D1D idle / #222222 hover / #252525 open with #FAFAFA circular toggle) or bind to my existing theme tokens, (b) whether multiple items can stay open simultaneously (recommended for long FAQs, exclusive=false) or enforce single-open exclusivity (exclusive=true), and (c) the question/answer items to render. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless tonal hierarchy, zero strokes/shadows)
- Stack container: flex flex-col gap-[8px], max-w-full (w-[276px] in compact card showcase; full-width in FAQ sections).
- Each card: overflow-hidden rounded-[14px], zero 1px border strokes, zero drop shadows:
  - Closed idle: #1D1D1D
  - Closed desktop non-touch hover: #222222
  - Open surface: #252525
- Trigger button: flex w-full items-center justify-between gap-3 px-[15px] py-[12px] text-left, focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/40.
  - Title text: 13px font-medium leading-[1.35] tracking-[-0.015em], #D8D8D8 idle → #FAFAFA open/hover.
  - Right circular toggle badge (24×24px, rounded-full, shrink-0):
    - Closed idle: #2C2C2C circle + #A3A3A3 "+" icon.
    - Closed hover: #383838 circle + #FAFAFA "+" icon + subtle scale(1.04); active press squeezes to scale(0.9).
    - Open: high-contrast #FAFAFA circle + #141414 "×" icon.
    - Single orthogonal "+" SVG (10×10, strokeWidth 1.6, round caps) rotates 0deg → 45deg with cubic-bezier(0.34, 1.45, 0.64, 1) over 280ms rather than swapping icons.
- Body copy: 12px leading-[1.52] text-[#9A9A9A] with right inset (pr-[44px]) aligned clear of the circular badge:
  - Opening: opacity 0 → 1 (220ms delay 45ms) & translateY -4px → 0 (260ms delay 35ms, cubic-bezier(0.22, 1, 0.36, 1)).
  - Closing: fast exit (110ms opacity, 130ms transform, 0ms delay) so text clears cleanly before the panel closes.

2. Interruptible 2nd-Order Spring Height Engine
- Drive each panel wrapper's height via a single demand-driven requestAnimationFrame loop (dt clamped <= 0.032s) with stiffness = 380 and damping = 2 * sqrt(380) * 0.88 (~34.3).
- Measure real intrinsic height dynamically from the inner content wrapper's offsetHeight; release height to "auto" once settled open (for responsive reflow) and snap to "0px" once settled closed.
- Keep React's initial inline height constant after mount so re-renders never overwrite live rAF heights; snap instantaneously under prefers-reduced-motion: reduce.

3. Accessibility & Semantics
- Use native <button type="button" aria-expanded aria-controls> triggers (do not hijack ArrowUp/ArrowDown/Home/End keys so keyboard users can still scroll naturally).
- Set inert and aria-hidden on collapsed panels so hidden links/content stay out of tab order and assistive tech while keeping DOM height measurable.
- Do not wrap small accordions in unnecessary landmark/region roles.

4. Check
- Clicking any card smoothly springs its height open while rotating "+" 45° into the white "×" circle; rapid clicks mid-animation reverse cleanly with preserved velocity and zero 1-frame snap; collapsed panels are inert to Tab focus; prefers-reduced-motion snaps cleanly with zero animation.`,
  code: `"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";

export interface AccordionItem {
  id: string;
  question: string;
  answer: string;
}

export interface DisclosureAccordionProps {
  items: readonly AccordionItem[];
  defaultOpenIds?: readonly string[];
  exclusive?: boolean;
  className?: string;
}

const SPRING_STIFFNESS = 380;
const SPRING_DAMP = 2 * Math.sqrt(SPRING_STIFFNESS) * 0.88;

interface HeightSpring {
  val: number;
  vel: number;
  target: number;
  isAuto: boolean;
}

export function DisclosureAccordion({
  items,
  defaultOpenIds,
  exclusive = false,
  className = "",
}: DisclosureAccordionProps) {
  const baseId = useId();
  const initialSetRef = useRef<Set<string>>(
    new Set(
      defaultOpenIds
        ? exclusive
          ? defaultOpenIds.slice(0, 1)
          : defaultOpenIds
        : items[0]
          ? [items[0].id]
          : []
    )
  );

  const [openIds, setOpenIds] = useState<string[]>(() => Array.from(initialSetRef.current));
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pressedId, setPressedId] = useState<string | null>(null);

  const panelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const contentRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const springsRef = useRef<Record<string, HeightSpring>>(
    Object.fromEntries(
      items.map((item) => [
        item.id,
        { val: 0, vel: 0, target: 0, isAuto: initialSetRef.current.has(item.id) },
      ])
    )
  );
  const wakeRef = useRef<() => void>(() => {});

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const syncTargets = useCallback(
    (nextOpenIds: readonly string[]) => {
      const openSet = new Set(nextOpenIds);
      const springs = springsRef.current;
      const reduced = isReducedMotion();

      for (const item of items) {
        let sp = springs[item.id];
        if (!sp) {
          sp = { val: 0, vel: 0, target: 0, isAuto: false };
          springs[item.id] = sp;
        }
        const panelEl = panelRefs.current[item.id];
        const contentEl = contentRefs.current[item.id];
        if (!panelEl || !contentEl) continue;

        const measured = contentEl.offsetHeight;
        const shouldOpen = openSet.has(item.id);

        if (sp.isAuto) {
          sp.val = measured;
          sp.isAuto = false;
        }

        sp.target = shouldOpen ? measured : 0;

        if (reduced) {
          sp.val = sp.target;
          sp.vel = 0;
          sp.isAuto = shouldOpen;
          panelEl.style.height = shouldOpen ? "auto" : "0px";
        } else {
          panelEl.style.height = \`\${Math.max(0, sp.val).toFixed(2)}px\`;
        }
      }

      if (!reduced) {
        wakeRef.current();
      }
    },
    [items]
  );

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

      for (const item of items) {
        const sp = springs[item.id];
        const panelEl = panelRefs.current[item.id];
        const contentEl = contentRefs.current[item.id];
        if (!sp || !panelEl || sp.isAuto) continue;

        if (sp.target > 0 && contentEl) {
          sp.target = contentEl.offsetHeight;
        }

        if (reduced) {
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
          panelEl.style.height = \`\${Math.max(0, sp.val).toFixed(2)}px\`;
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
  }, [items]);

  const hasMountedRef = useRef(false);
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    syncTargets(openIds);
  }, [openIds, syncTargets]);

  const handleToggle = (id: string) => {
    setOpenIds((prev) => {
      const isOpen = prev.includes(id);
      if (exclusive) return isOpen ? [] : [id];
      return isOpen ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  return (
    <div className={\`flex w-full max-w-[360px] flex-col gap-[8px] select-none \${className}\`}>
      {items.map((item) => {
        const isOpen = openIds.includes(item.id);
        const isHovered = hoveredId === item.id;
        const isPressed = pressedId === item.id;
        const panelId = \`\${baseId}-panel-\${item.id}\`;
        const triggerId = \`\${baseId}-trigger-\${item.id}\`;

        return (
          <div
            key={item.id}
            data-open={isOpen ? "true" : "false"}
            className="overflow-hidden rounded-[14px] transition-[background-color] duration-200 ease-out motion-reduce:transition-none"
            style={{
              backgroundColor: isOpen ? "#252525" : isHovered ? "#222222" : "#1D1D1D",
            }}
          >
            <button
              id={triggerId}
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onPointerEnter={(e) => {
                if (e.pointerType !== "touch") setHoveredId(item.id);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType !== "touch") {
                  setHoveredId((cur) => (cur === item.id ? null : cur));
                  setPressedId((cur) => (cur === item.id ? null : cur));
                }
              }}
              onPointerDown={() => setPressedId(item.id)}
              onPointerUp={() => setPressedId(null)}
              onPointerCancel={() => setPressedId(null)}
              onClick={() => handleToggle(item.id)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] px-[15px] py-[12px] text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/40"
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
                  backgroundColor: isOpen ? "#FAFAFA" : isHovered ? "#383838" : "#2C2C2C",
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
                    color: isOpen ? "#141414" : isHovered ? "#FAFAFA" : "#A3A3A3",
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
                height: initialSetRef.current.has(item.id) ? "auto" : "0px",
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
  );
}

// Example usage:
export function DisclosureAccordionDemo() {
  return (
    <DisclosureAccordion
      exclusive
      items={[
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
      ]}
    />
  );
}`,
};
