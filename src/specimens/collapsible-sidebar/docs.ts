import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone borderless Collapsible Sidebar component with a top brand header and a right-anchored squircle chevron toggle (< / >) that smoothly springs between expanded (192px) and collapsed icon-rail (50px) widths via a 2nd-order spring. All icons use lucide-react (ChevronLeft, Home, Inbox, Heart, Calendar, Settings). Leading nav icons stay optically locked inside a fixed 32px slot while a sliding active indicator tracks the selected row in both states. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, navigation items/routes, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark surfaces (#222222 sidebar, #303030 arrow button and sliding active pill) or bind to my theme tokens, (b) collapsed/expanded widths (default 50px ↔ 192px), brand name/mark, and navigation items, and (c) whether expanded/active states should be controlled or uncontrolled. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless tonal hierarchy, zero strokes/shadows)
- Sidebar container (<aside>): flex shrink-0 flex-col gap-[10px] overflow-hidden rounded-[20px] bg-[#222222] p-[9px]; springs between width 50px (collapsed) and 192px (expanded).
- Header row (relative flex h-[32px] w-full items-center):
  - Brand avatar + title sit on the left (24×24 rounded-full #FAFAFA monogram circle with #141414 bold initial + semibold #FAFAFA label); they fade and scale subtly out before collapsing and reappear on expansion.
  - Chevron toggle button (absolute top-0 right-0 h-[32px] w-[32px] rounded-[10px] bg-[#303030] hover:bg-[#3A3A3A]): anchored to the right edge so it sits at top-right when expanded and glides dead-center inside the 50px collapsed rail (9px + 32px + 9px = 50px). Its ChevronLeft icon rotates 0deg (<) ↔ 180deg (>) over 320ms cubic-bezier(0.22, 1, 0.36, 1).
- Zero-shift nav rail & sliding active pill:
  - Every nav button is h-[32px] w-full flex items-center overflow-hidden rounded-[10px] with a fixed 32×32px shrink-0 icon slot so icons never shift horizontally.
  - A shared absolute background pill (bg-[#303030] rounded-[10px] h-[32px]) slides vertically via translate3d(0, activeIndex * 34px, 0) and naturally morphs between a 32×32 square (collapsed) and full-width pill (expanded).
- Choreographed label reveal:
  - Opening: opacity 0 → 1 (200ms delay 55ms) & translateX -5px → 0 (240ms delay 45ms, cubic-bezier(0.22, 1, 0.36, 1)).
  - Closing: fast fade-out (85ms opacity, 105ms transform, 0ms delay) so labels vanish cleanly before the rail narrows.

2. 2nd-Order Spring Width Engine
- Drive sidebar width via a single demand-driven rAF loop (dt clamped <= 0.032s) with stiffness = 360 and damping = 2 * sqrt(360) * 0.82 (~31.1).
- Initialize sidebar width imperatively via useLayoutEffect (paired with a default Tailwind width class and zero JSX inline width style) so React re-renders never overwrite live rAF widths; sync prefers-reduced-motion inside useEffect (StrictMode-safe) and snap width immediately when enabled.

3. Accessibility
- Semantic <aside>, <nav id={navId}>, aria-expanded + aria-controls={navId} + title on the arrow toggle, aria-current="page" on the active navigation item, and aria-label plus collapsed-only title tooltips (title={expanded ? undefined : label}) on every nav button so icon-only collapsed mode stays clear on hover and screen readers.

4. Check
- Clicking the top-right arrow button rotates < into > and springs the sidebar smoothly between 192px and 50px; the toggle button glides into the centered top slot when collapsed; nav icons never shift horizontally; the active pill glides smoothly between rows in both collapsed and expanded states.`,
  code: `"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Calendar, ChevronLeft, Heart, Home, Inbox, Settings } from "lucide-react";

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export interface CollapsibleSidebarProps {
  brandName?: string;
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
  { id: "inbox", label: "Inbox", icon: <Inbox className="h-[15px] w-[15px]" strokeWidth={1.75} aria-hidden="true" /> },
  { id: "liked", label: "Liked", icon: <Heart className="h-[15px] w-[15px]" strokeWidth={1.75} aria-hidden="true" /> },
  { id: "calendar", label: "Calendar", icon: <Calendar className="h-[15px] w-[15px]" strokeWidth={1.75} aria-hidden="true" /> },
  { id: "settings", label: "Settings", icon: <Settings className="h-[15px] w-[15px]" strokeWidth={1.75} aria-hidden="true" /> },
];

const ROW_STEP = 34; // 32px row + 2px gap
const SIDEBAR_K = 360;
const SIDEBAR_DAMP = 2 * Math.sqrt(SIDEBAR_K) * 0.82;

export function CollapsibleSidebar({
  brandName = "Jack",
  items = DEFAULT_ITEMS,
  defaultExpanded = true,
  defaultActiveId = "inbox",
  collapsedWidth = 50,
  expandedWidth = 192,
  onActiveChange,
  className = "",
}: CollapsibleSidebarProps) {
  const safeItems = items.length > 0 ? items : DEFAULT_ITEMS;
  const initWidth = defaultExpanded ? expandedWidth : collapsedWidth;
  const navId = useId();

  const [expanded, setExpanded] = useState(defaultExpanded);
  const [activeId, setActiveId] = useState(defaultActiveId ?? safeItems[0].id);
  const [reducedMotion, setReducedMotion] = useState(false);

  const sidebarRef = useRef<HTMLElement | null>(null);
  const wakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(false);
  const phys = useRef({ w: initWidth, vel: 0, target: initWidth });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const applyWidth = useCallback(() => {
    if (sidebarRef.current) {
      sidebarRef.current.style.width = \`\${Math.max(collapsedWidth, phys.current.w).toFixed(2)}px\`;
    }
  }, [collapsedWidth]);

  const snapWidthToTarget = useCallback(() => {
    const p = phys.current;
    p.w = p.target;
    p.vel = 0;
    applyWidth();
  }, [applyWidth]);

  useLayoutEffect(() => {
    applyWidth();
  }, [applyWidth]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      snapWidthToTarget();
    }
  }, [reducedMotion, snapWidthToTarget]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;

      if (reducedRef.current) {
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

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyWidth]);

  useEffect(() => {
    phys.current.target = expanded ? expandedWidth : collapsedWidth;
    if (reducedMotion) {
      snapWidthToTarget();
      return;
    }
    wakeRef.current();
  }, [expanded, expandedWidth, collapsedWidth, reducedMotion, snapWidthToTarget]);

  const avatarInitial = brandName.trim().charAt(0).toUpperCase() || "J";
  const activeIndex = Math.max(
    0,
    safeItems.findIndex((item) => item.id === activeId)
  );

  return (
    <aside
      ref={sidebarRef}
      aria-label="Sidebar navigation"
      className={\`flex \${defaultExpanded ? "w-[192px]" : "w-[50px]"} shrink-0 flex-col gap-[10px] overflow-hidden rounded-[20px] bg-[#222222] p-[9px] select-none \${className}\`}
    >
      <div className="relative flex h-[32px] w-full items-center">
        <div
          aria-hidden={!expanded}
          className="pointer-events-none flex items-center gap-[8px] pl-[3px] pr-[38px] motion-reduce:!transition-none"
          style={{
            opacity: expanded ? 1 : 0,
            transform: expanded
              ? "translate3d(0px, 0px, 0) scale(1)"
              : "translate3d(-6px, 0px, 0) scale(0.92)",
            transition: expanded
              ? "opacity 210ms cubic-bezier(0.22, 1, 0.36, 1) 60ms, transform 260ms cubic-bezier(0.22, 1, 0.36, 1) 45ms"
              : "opacity 85ms ease-out 0ms, transform 110ms ease-out 0ms",
          }}
        >
          <span className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full bg-[#FAFAFA] text-[11.5px] leading-none font-bold tracking-[-0.02em] text-[#141414]">
            {avatarInitial}
          </span>
          <span className="whitespace-nowrap text-[12.5px] leading-none font-semibold tracking-[-0.015em] text-[#FAFAFA]">
            {brandName}
          </span>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={navId}
          aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
          title={expanded ? "Collapse sidebar" : "Expand sidebar"}
          onClick={() => setExpanded((prev) => !prev)}
          className="absolute top-0 right-0 inline-flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[10px] bg-[#303030] text-[#FAFAFA] transition-[background-color,transform] duration-150 hover:bg-[#3A3A3A] active:scale-[0.93] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40"
        >
          <ChevronLeft
            className="h-[14px] w-[14px] motion-reduce:!transition-none"
            strokeWidth={2}
            aria-hidden="true"
            style={{
              transform: expanded ? "rotate(0deg)" : "rotate(180deg)",
              transition: "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        </button>
      </div>

      <nav id={navId} aria-label="Primary sections" className="relative flex flex-col gap-[2px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[32px] rounded-[10px] bg-[#303030] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            transform: \`translate3d(0px, \${activeIndex * ROW_STEP}px, 0)\`,
          }}
        />

        {safeItems.map((item) => {
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              aria-label={item.label}
              title={expanded ? undefined : item.label}
              onClick={() => {
                setActiveId(item.id);
                onActiveChange?.(item.id);
              }}
              className={\`relative z-10 flex h-[32px] w-full cursor-pointer items-center overflow-hidden rounded-[10px] transition-[background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40 \${
                isActive ? "text-[#FAFAFA]" : "text-[#8A8A8A] hover:bg-white/[0.04] hover:text-[#D8D8D8]"
              }\`}
            >
              <span className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center">
                {item.icon}
              </span>
              <span
                aria-hidden="true"
                className={\`whitespace-nowrap pr-2 text-[12px] leading-none tracking-[-0.01em] motion-reduce:!transition-none \${
                  isActive ? "font-semibold" : "font-medium"
                }\`}
                style={{
                  opacity: expanded ? 1 : 0,
                  transform: expanded ? "translate3d(0px, 0px, 0)" : "translate3d(-5px, 0px, 0)",
                  transition: expanded
                    ? "opacity 200ms cubic-bezier(0.22, 1, 0.36, 1) 55ms, transform 240ms cubic-bezier(0.22, 1, 0.36, 1) 45ms"
                    : "opacity 85ms ease-out 0ms, transform 105ms ease-out 0ms",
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
