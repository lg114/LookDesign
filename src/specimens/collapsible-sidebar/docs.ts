import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone borderless Collapsible Sidebar rail component that smoothly springs between a narrow icon rail (46px) and a labeled navigation sidebar (124px) via a 2nd-order spring. Leading Lucide icons (PanelLeft, Home, Compass, Layers) stay optically locked inside a fixed 32px slot so they never shift horizontally during expansion, while labels fade in after opening and exit cleanly before narrowing. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, navigation items/routes, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark surfaces (#242424 sidebar, #323232 active nav item, #2B2B2B hover) or bind to my theme tokens, (b) collapsed/expanded widths (default 46px ↔ 124px) and navigation items, and (c) whether expanded/active states should be controlled or uncontrolled. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless tonal hierarchy, zero strokes/shadows)
- Sidebar rail (<aside>): flex shrink-0 flex-col gap-[4px] overflow-hidden rounded-[14px] bg-[#242424] p-[7px]; springs between width 46px (collapsed) and 124px (expanded).
- Zero-shift icon rail anchor: every nav button is h-[32px] w-full flex items-center overflow-hidden rounded-[9px], with the icon centered inside a fixed 32×32px shrink-0 leading box (7px + 32px + 7px = 46px) so icons sit dead-center when collapsed and never shift horizontally when expanded.
- Choreographed label reveal: whitespace-nowrap text-[12px] font-medium:
  - Opening: opacity 0 → 1 (200ms delay 55ms) & translateX -4px → 0 (240ms delay 45ms, cubic-bezier(0.22, 1, 0.36, 1)).
  - Closing: fast fade-out (90ms opacity, 110ms transform, 0ms delay) so labels vanish cleanly before the rail narrows.

2. 2nd-Order Spring Width Engine
- Drive sidebar width via a single demand-driven rAF loop (dt clamped <= 0.032s) with stiffness = 380 and damping = 2 * sqrt(380) * 0.80 (~31.2).
- Keep JSX initial inline width static after mount so React re-renders never overwrite live rAF widths; snap cleanly under prefers-reduced-motion: reduce.

3. Accessibility
- Semantic <aside>, <nav>, aria-expanded on the toggle trigger, aria-current="page" on the active navigation item, and aria-label on every button so icon-only collapsed mode stays fully accessible.

4. Check
- Clicking the top toggle smoothly springs the sidebar between 46px and 124px; icons never shift horizontally; nav labels appear after opening and vanish cleanly before closing; switching nav items works in both collapsed and expanded states.`,
  code: `"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Compass, Home, Layers, PanelLeft } from "lucide-react";

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export interface CollapsibleSidebarProps {
  items?: readonly SidebarNavItem[];
  defaultExpanded?: boolean;
  defaultActiveId?: string;
  collapsedWidth?: number;
  expandedWidth?: number;
  onActiveChange?: (id: string) => void;
  className?: string;
}

const DEFAULT_ITEMS: readonly SidebarNavItem[] = [
  { id: "home", label: "Home", icon: <Home className="h-[15px] w-[15px]" strokeWidth={1.75} aria-hidden="true" /> },
  { id: "explore", label: "Explore", icon: <Compass className="h-[15px] w-[15px]" strokeWidth={1.75} aria-hidden="true" /> },
  { id: "layers", label: "Layers", icon: <Layers className="h-[15px] w-[15px]" strokeWidth={1.75} aria-hidden="true" /> },
];

const SIDEBAR_K = 380;
const SIDEBAR_DAMP = 2 * Math.sqrt(SIDEBAR_K) * 0.8;

export function CollapsibleSidebar({
  items = DEFAULT_ITEMS,
  defaultExpanded = false,
  defaultActiveId,
  collapsedWidth = 46,
  expandedWidth = 124,
  onActiveChange,
  className = "",
}: CollapsibleSidebarProps) {
  const safeItems = items.length > 0 ? items : DEFAULT_ITEMS;
  const initWidth = defaultExpanded ? expandedWidth : collapsedWidth;
  const initWidthRef = useRef(initWidth);

  const [expanded, setExpanded] = useState(defaultExpanded);
  const [activeId, setActiveId] = useState(defaultActiveId ?? safeItems[0].id);

  const sidebarRef = useRef<HTMLElement | null>(null);
  const wakeRef = useRef<() => void>(() => {});
  const phys = useRef({ w: initWidth, vel: 0, target: initWidth });

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const applyWidth = useCallback(() => {
    if (sidebarRef.current) {
      sidebarRef.current.style.width = \`\${Math.max(collapsedWidth, phys.current.w).toFixed(2)}px\`;
    }
  }, [collapsedWidth]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;

      if (isReducedMotion()) {
        p.w = p.target;
        p.vel = 0;
        applyWidth();
        lastTs = 0;
        return;
      }

      p.vel += ((p.target - p.w) * SIDEBAR_K - p.vel * SIDEBAR_DAMP) * dt;
      p.w += p.vel * dt;

      const done = Math.abs(p.target - p.w) < 0.06 && Math.abs(p.vel) < 0.25;
      if (done) { p.w = p.target; p.vel = 0; }

      applyWidth();
      if (!done) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    applyWidth();
    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyWidth]);

  useEffect(() => {
    const p = phys.current;
    p.target = expanded ? expandedWidth : collapsedWidth;
    if (isReducedMotion()) {
      p.w = p.target;
      p.vel = 0;
      applyWidth();
      return;
    }
    wakeRef.current();
  }, [expanded, expandedWidth, collapsedWidth, applyWidth]);

  return (
    <aside
      ref={sidebarRef}
      aria-label="Sidebar navigation"
      className={\`flex shrink-0 flex-col gap-[4px] overflow-hidden rounded-[14px] bg-[#242424] p-[7px] select-none \${className}\`}
      style={{ width: \`\${initWidthRef.current}px\` }}
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex h-[32px] w-full cursor-pointer items-center overflow-hidden rounded-[9px] text-[#A3A3A3] transition-[background-color,color,transform] duration-150 hover:bg-[#2E2E2E] hover:text-[#FAFAFA] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40"
      >
        <span className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center">
          <PanelLeft className="h-[15px] w-[15px]" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span
          aria-hidden="true"
          className="whitespace-nowrap pr-2 text-[11px] leading-none font-medium text-[#787878] motion-reduce:!transition-none"
          style={{
            opacity: expanded ? 1 : 0,
            transform: expanded ? "translate3d(0px, 0px, 0)" : "translate3d(-4px, 0px, 0)",
            transition: expanded
              ? "opacity 200ms cubic-bezier(0.22, 1, 0.36, 1) 55ms, transform 240ms cubic-bezier(0.22, 1, 0.36, 1) 45ms"
              : "opacity 90ms ease-out 0ms, transform 110ms ease-out 0ms",
          }}
        >
          Menu
        </span>
      </button>

      <div className="my-[2px] h-px w-full bg-white/[0.05]" aria-hidden="true" />

      <nav aria-label="Primary sections" className="flex flex-col gap-[3px]">
        {safeItems.map((item) => {
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              aria-label={item.label}
              onClick={() => {
                setActiveId(item.id);
                onActiveChange?.(item.id);
              }}
              className={\`flex h-[32px] w-full cursor-pointer items-center overflow-hidden rounded-[9px] transition-[background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40 \${
                isActive ? "bg-[#323232] text-[#FAFAFA]" : "text-[#8A8A8A] hover:bg-[#2B2B2B] hover:text-[#D8D8D8]"
              }\`}
            >
              <span className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center">
                {item.icon}
              </span>
              <span
                aria-hidden="true"
                className="whitespace-nowrap pr-2 text-[12px] leading-none font-medium tracking-[-0.01em] motion-reduce:!transition-none"
                style={{
                  opacity: expanded ? 1 : 0,
                  transform: expanded ? "translate3d(0px, 0px, 0)" : "translate3d(-4px, 0px, 0)",
                  transition: expanded
                    ? "opacity 200ms cubic-bezier(0.22, 1, 0.36, 1) 55ms, transform 240ms cubic-bezier(0.22, 1, 0.36, 1) 45ms"
                    : "opacity 90ms ease-out 0ms, transform 110ms ease-out 0ms",
                }}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}`,
};
