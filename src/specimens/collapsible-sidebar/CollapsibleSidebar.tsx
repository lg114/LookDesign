"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  Heart,
  Home,
  Inbox,
  Settings,
  type LucideIcon,
} from "lucide-react";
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
  { id: "inbox", label: "Inbox", Icon: Inbox },
  { id: "liked", label: "Liked", Icon: Heart },
  { id: "calendar", label: "Calendar", Icon: Calendar },
  { id: "settings", label: "Settings", Icon: Settings },
] as const;

const COLLAPSED_W = 50; // 9px padding + 32px slot + 9px padding
const EXPANDED_W = 192;
const ROW_H = 32;
const ROW_GAP = 2;

const SIDEBAR_K = 360;
const SIDEBAR_DAMP = springDamp(SIDEBAR_K, 0.82);

export function CollapsibleSidebar({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const navId = useId();

  const [expanded, setExpanded] = useState(true);
  const [activeId, setActiveId] = useState<string>("inbox");

  const sidebarRef = useRef<HTMLElement | null>(null);
  const wakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(reducedMotion);

  const phys = useRef({ w: EXPANDED_W, vel: 0, target: EXPANDED_W });

  const applyWidth = useCallback(() => {
    if (sidebarRef.current) {
      sidebarRef.current.style.width = `${Math.max(COLLAPSED_W, phys.current.w).toFixed(2)}px`;
    }
  }, []);

  const snapWidthToTarget = useCallback(() => {
    const p = phys.current;
    p.w = p.target;
    p.vel = 0;
    applyWidth();
  }, [applyWidth]);

  // Initialize rail width imperatively before first paint so React never overwrites live rAF values
  useLayoutEffect(() => {
    applyWidth();
  }, [applyWidth]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and snap width immediately when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      snapWidthToTarget();
    }
  }, [reducedMotion, snapWidthToTarget]);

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

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyWidth]);

  useEffect(() => {
    phys.current.target = expanded ? EXPANDED_W : COLLAPSED_W;
    if (reducedMotion) {
      snapWidthToTarget();
      return;
    }
    wakeRef.current();
  }, [expanded, reducedMotion, snapWidthToTarget]);

  // Autonomous gallery choreography: collapse -> switch item -> expand -> reset
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setExpanded(true);
        setActiveId("inbox");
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
          setExpanded(false);
          step += 1;
          schedule(1400);
        } else if (phase === 1) {
          setActiveId("liked");
          step += 1;
          schedule(1000);
        } else if (phase === 2) {
          setExpanded(true);
          step += 1;
          schedule(1450);
        } else {
          setActiveId("inbox");
          step += 1;
          schedule(1350);
        }
      }, delayMs);
    };

    schedule(900);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeId)
  );

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <aside
        ref={sidebarRef}
        aria-label="Sidebar navigation"
        data-testid="collapsible-sidebar"
        data-expanded={expanded ? "true" : "false"}
        data-active={activeId}
        className="flex w-[192px] shrink-0 flex-col gap-[10px] overflow-hidden rounded-[20px] bg-[#222222] p-[9px]"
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
              J
            </span>
            <span className="whitespace-nowrap text-[12.5px] leading-none font-semibold tracking-[-0.015em] text-[#FAFAFA]">
              Jack
            </span>
          </div>

          <button
            type="button"
            data-testid="sidebar-toggle"
            aria-expanded={expanded}
            aria-controls={navId}
            aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
            title={expanded ? "Collapse sidebar" : "Expand sidebar"}
            disabled={!interactive}
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              stopAutoDemo();
              setExpanded((prev) => !prev);
            }}
            className={`absolute top-0 right-0 inline-flex h-[32px] w-[32px] items-center justify-center rounded-[10px] bg-[#303030] text-[#FAFAFA] transition-[background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40 ${
              interactive
                ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#3A3A3A] active:scale-[0.93]"
                : "pointer-events-none"
            }`}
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
              transform: `translate3d(0px, ${activeIndex * (ROW_H + ROW_GAP)}px, 0)`,
            }}
          />

          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = id === activeId;
            return (
              <button
                key={id}
                type="button"
                data-testid={`sidebar-nav-${id}`}
                aria-current={isActive ? "page" : undefined}
                aria-label={label}
                title={expanded ? undefined : label}
                disabled={!interactive}
                onClick={(e) => {
                  if (!interactive) return;
                  e.stopPropagation();
                  stopAutoDemo();
                  setActiveId(id);
                }}
                className={`relative z-10 flex h-[32px] w-full items-center overflow-hidden rounded-[10px] transition-[background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40 ${
                  interactive ? "cursor-pointer" : "pointer-events-none"
                } ${
                  isActive
                    ? "text-[#FAFAFA]"
                    : "text-[#8A8A8A] [@media(hover:hover)]:hover:bg-white/[0.04] [@media(hover:hover)]:hover:text-[#D8D8D8]"
                }`}
              >
                <span className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center">
                  <Icon
                    className="h-[15px] w-[15px]"
                    strokeWidth={isActive ? 1.9 : 1.75}
                    aria-hidden="true"
                  />
                </span>
                <span
                  aria-hidden="true"
                  className={`whitespace-nowrap pr-2 text-[12px] leading-none tracking-[-0.01em] motion-reduce:!transition-none ${
                    isActive ? "font-semibold" : "font-medium"
                  }`}
                  style={{
                    opacity: expanded ? 1 : 0,
                    transform: expanded ? "translate3d(0px, 0px, 0)" : "translate3d(-5px, 0px, 0)",
                    transition: expanded
                      ? "opacity 200ms cubic-bezier(0.22, 1, 0.36, 1) 55ms, transform 240ms cubic-bezier(0.22, 1, 0.36, 1) 45ms"
                      : "opacity 85ms ease-out 0ms, transform 105ms ease-out 0ms",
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
