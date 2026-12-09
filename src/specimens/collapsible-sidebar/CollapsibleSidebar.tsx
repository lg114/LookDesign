"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Compass, Home, Layers, PanelLeft, type LucideIcon } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { springDamp, stepDt } from "@/lib/motion";

interface NavItem {
  id: string;
  label: string;
  Icon: LucideIcon;
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: "home", label: "Home", Icon: Home },
  { id: "explore", label: "Explore", Icon: Compass },
  { id: "layers", label: "Layers", Icon: Layers },
] as const;

const COLLAPSED_W = 46;
const EXPANDED_W = 124;

const SIDEBAR_K = 380;
const SIDEBAR_DAMP = springDamp(SIDEBAR_K, 0.8);

export function CollapsibleSidebar({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [expanded, setExpanded] = useState(false);
  const [activeId, setActiveId] = useState<string>(NAV_ITEMS[0].id);

  const sidebarRef = useRef<HTMLElement | null>(null);
  const wakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  const phys = useRef({ w: COLLAPSED_W, vel: 0, target: COLLAPSED_W });

  const applyWidth = useCallback(() => {
    if (sidebarRef.current) {
      sidebarRef.current.style.width = `${Math.max(COLLAPSED_W, phys.current.w).toFixed(2)}px`;
    }
  }, []);

  // Demand-driven 2nd-order spring for standalone sidebar rail width
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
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
      if (done) {
        p.w = p.target;
        p.vel = 0;
      }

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
    p.target = expanded ? EXPANDED_W : COLLAPSED_W;
    if (reducedRef.current) {
      p.w = p.target;
      p.vel = 0;
      applyWidth();
      return;
    }
    wakeRef.current();
  }, [expanded, applyWidth]);

  // Autonomous gallery choreography: expand -> switch item -> collapse -> reset
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setExpanded(false);
        setActiveId(NAV_ITEMS[0].id);
      }
      return;
    }

    let timerId: number | null = null;
    let step = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        const phase = step % 4;
        if (phase === 0) {
          setExpanded(true);
          step += 1;
          schedule(1500);
        } else if (phase === 1) {
          setActiveId(NAV_ITEMS[1].id);
          step += 1;
          schedule(1400);
        } else if (phase === 2) {
          setExpanded(false);
          step += 1;
          schedule(1500);
        } else {
          setActiveId(NAV_ITEMS[0].id);
          step += 1;
          schedule(1300);
        }
      }, delayMs);
    };

    schedule(650);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <aside
        ref={sidebarRef}
        aria-label="Sidebar navigation"
        data-testid="collapsible-sidebar"
        data-expanded={expanded ? "true" : "false"}
        data-active={activeId}
        className="flex shrink-0 flex-col gap-[4px] overflow-hidden rounded-[14px] bg-[#242424] p-[7px]"
        style={{ width: `${COLLAPSED_W}px` }}
      >
        <button
          type="button"
          data-testid="sidebar-toggle"
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
          disabled={!interactive}
          onClick={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            stopAutoDemo();
            setExpanded((prev) => !prev);
          }}
          className={`flex h-[32px] w-full items-center overflow-hidden rounded-[9px] text-[#A3A3A3] transition-[background-color,color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40 ${
            interactive
              ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#2E2E2E] [@media(hover:hover)]:hover:text-[#FAFAFA] active:scale-[0.95]"
              : "pointer-events-none"
          }`}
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
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = id === activeId;
            return (
              <button
                key={id}
                type="button"
                data-testid={`sidebar-nav-${id}`}
                aria-current={isActive ? "page" : undefined}
                aria-label={label}
                disabled={!interactive}
                onClick={(e) => {
                  if (!interactive) return;
                  e.stopPropagation();
                  stopAutoDemo();
                  setActiveId(id);
                }}
                className={`flex h-[32px] w-full items-center overflow-hidden rounded-[9px] transition-[background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40 ${
                  interactive ? "cursor-pointer" : "pointer-events-none"
                } ${
                  isActive
                    ? "bg-[#323232] text-[#FAFAFA]"
                    : "text-[#8A8A8A] [@media(hover:hover)]:hover:bg-[#2B2B2B] [@media(hover:hover)]:hover:text-[#D8D8D8]"
                }`}
              >
                <span className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center">
                  <Icon className="h-[15px] w-[15px]" strokeWidth={1.75} aria-hidden="true" />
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
                  {label}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>
    </div>
  );
}
