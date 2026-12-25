"use client";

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
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  activeId?: string;
  defaultActiveId?: string;
  onActiveChange?: (id: string) => void;
  collapsedWidth?: number;
  expandedWidth?: number;
  disabled?: boolean;
  className?: string;
}

const ic = "h-[15px] w-[15px]";
const DEFAULT_ITEMS: readonly SidebarNavItem[] = [
  { id: "home", label: "Home", icon: <Home className={ic} strokeWidth={1.75} aria-hidden="true" /> },
  { id: "inbox", label: "Inbox", icon: <Inbox className={ic} strokeWidth={1.75} aria-hidden="true" /> },
  { id: "liked", label: "Liked", icon: <Heart className={ic} strokeWidth={1.75} aria-hidden="true" /> },
  { id: "calendar", label: "Calendar", icon: <Calendar className={ic} strokeWidth={1.75} aria-hidden="true" /> },
  { id: "settings", label: "Settings", icon: <Settings className={ic} strokeWidth={1.75} aria-hidden="true" /> },
];

const ROW_STEP = 34, SIDEBAR_K = 360, SIDEBAR_D = 2 * Math.sqrt(SIDEBAR_K) * 0.82;
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 dark:focus-visible:outline-white/40";

export function CollapsibleSidebar({
  brandName = "Jack",
  items = DEFAULT_ITEMS,
  expanded: controlledExpanded,
  defaultExpanded = true,
  onExpandedChange,
  activeId: controlledActiveId,
  defaultActiveId = "inbox",
  onActiveChange,
  collapsedWidth = 50,
  expandedWidth = 192,
  disabled = false,
  className = "",
}: CollapsibleSidebarProps) {
  const safeItems = items.length > 0 ? items : DEFAULT_ITEMS;
  const navId = useId();
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const [internalActiveId, setInternalActiveId] = useState(defaultActiveId ?? safeItems[0].id);

  const expanded = controlledExpanded ?? internalExpanded;
  const activeId = controlledActiveId ?? internalActiveId;
  const initW = expanded ? expandedWidth : collapsedWidth;

  const sidebarRef = useRef<HTMLElement | null>(null);
  const rt = useRef({ w: initW, vel: 0, target: initW, reduced: false, wake: () => {} });

  const applyWidth = useCallback(() => {
    if (sidebarRef.current) sidebarRef.current.style.width = `${Math.max(collapsedWidth, rt.current.w).toFixed(2)}px`;
  }, [collapsedWidth]);

  const snapWidth = useCallback(() => {
    rt.current.w = rt.current.target;
    rt.current.vel = 0;
    applyWidth();
  }, [applyWidth]);

  useLayoutEffect(applyWidth, [applyWidth]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      if (mq.matches) snapWidth();
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [snapWidth]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = rt.current;

      if (p.reduced) { p.w = p.target; p.vel = 0; applyWidth(); lastTs = 0; return; }
      p.vel += ((p.target - p.w) * SIDEBAR_K - p.vel * SIDEBAR_D) * dt;
      p.w += p.vel * dt;
      const done = Math.abs(p.target - p.w) < 0.06 && Math.abs(p.vel) < 0.25;
      if (done) { p.w = p.target; p.vel = 0; }
      applyWidth();
      if (!done) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const state = rt.current;
    state.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
    return () => { state.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [applyWidth]);

  useEffect(() => {
    rt.current.target = expanded ? expandedWidth : collapsedWidth;
    if (rt.current.reduced) snapWidth();
    else rt.current.wake();
  }, [expanded, expandedWidth, collapsedWidth, snapWidth]);

  const activeIndex = Math.max(0, safeItems.findIndex((item) => item.id === activeId));
  const toggleLabel = expanded ? "Collapse sidebar" : "Expand sidebar";

  return (
    <aside
      ref={sidebarRef}
      aria-label="Sidebar navigation"
      data-testid="collapsible-sidebar"
      data-expanded={expanded ? "true" : "false"}
      data-active={activeId}
      className={`flex ${expanded ? "w-[192px]" : "w-[50px]"} shrink-0 flex-col gap-[10px] overflow-hidden rounded-[20px] bg-[#F3F3F3] p-[9px] select-none dark:bg-[#222222] ${className}`}
    >
      <div className="relative flex h-[32px] w-full items-center">
        <div
          aria-hidden={!expanded}
          className="pointer-events-none flex items-center gap-[8px] pr-[38px] pl-[3px] motion-reduce:!transition-none"
          style={{
            opacity: expanded ? 1 : 0,
            transform: expanded ? "translate(0px, 0px) scale(1)" : "translate(-6px, 0px) scale(0.92)",
            transition: expanded
              ? `opacity 210ms ${EASE_OUT} 60ms, transform 260ms ${EASE_OUT} 45ms`
              : "opacity 85ms ease-out 0ms, transform 110ms ease-out 0ms",
          }}
        >
          <span className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full bg-[#141414] text-[11.5px] leading-none font-bold tracking-[-0.02em] text-[#FFFFFF] dark:bg-[#FAFAFA] dark:text-[#141414]">
            {brandName.trim().charAt(0).toUpperCase() || "J"}
          </span>
          <span className="text-[12.5px] leading-none font-semibold tracking-[-0.015em] whitespace-nowrap text-[#141414] dark:text-[#FAFAFA]">
            {brandName}
          </span>
        </div>

        <button
          type="button"
          data-testid="sidebar-toggle"
          disabled={disabled}
          aria-expanded={expanded}
          aria-controls={navId}
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={(e) => {
            if (disabled) return;
            e.stopPropagation();
            const next = !expanded;
            if (controlledExpanded === undefined) setInternalExpanded(next);
            onExpandedChange?.(next);
          }}
          className={`absolute top-0 right-0 inline-flex h-[32px] w-[32px] items-center justify-center rounded-[10px] bg-[#E4E4E4] text-[#141414] transition-[background-color,transform] duration-150 dark:bg-[#303030] dark:text-[#FAFAFA] ${FOCUS_RING} ${
            disabled
              ? "pointer-events-none"
              : "cursor-pointer active:scale-[0.93] [@media(hover:hover)]:hover:bg-[#DADADA] dark:[@media(hover:hover)]:hover:bg-[#3A3A3A]"
          }`}
        >
          <ChevronLeft
            className="h-[14px] w-[14px] motion-reduce:!transition-none"
            strokeWidth={2}
            aria-hidden="true"
            style={{ transform: expanded ? "rotate(0deg)" : "rotate(180deg)", transition: `transform 320ms ${EASE_OUT}` }}
          />
        </button>
      </div>

      <nav id={navId} aria-label="Primary sections" className="relative flex flex-col gap-[2px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[32px] rounded-[10px] bg-[#E4E4E4] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:bg-[#303030]"
          style={{ transform: `translate(0px, ${activeIndex * ROW_STEP}px)` }}
        />

        {safeItems.map((item) => {
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`sidebar-nav-${item.id}`}
              disabled={disabled}
              tabIndex={disabled ? -1 : 0}
              aria-current={isActive ? "page" : undefined}
              aria-label={item.label}
              title={expanded ? undefined : item.label}
              onClick={(e) => {
                if (disabled) return;
                e.stopPropagation();
                if (controlledActiveId === undefined) setInternalActiveId(item.id);
                onActiveChange?.(item.id);
              }}
              className={`relative z-10 flex h-[32px] w-full items-center overflow-hidden rounded-[10px] transition-[background-color,color] duration-150 ${FOCUS_RING} ${
                disabled ? "pointer-events-none" : "cursor-pointer"
              } ${
                isActive
                  ? "text-[#141414] dark:text-[#FAFAFA]"
                  : "text-[#666666] [@media(hover:hover)]:hover:bg-black/[0.045] [@media(hover:hover)]:hover:text-[#1F1F1F] dark:text-[#8A8A8A] dark:[@media(hover:hover)]:hover:bg-white/[0.04] dark:[@media(hover:hover)]:hover:text-[#D8D8D8]"
              }`}
            >
              <span className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center">{item.icon}</span>
              <span
                aria-hidden="true"
                className={`pr-2 text-[12px] leading-none tracking-[-0.01em] whitespace-nowrap motion-reduce:!transition-none ${isActive ? "font-semibold" : "font-medium"}`}
                style={{
                  opacity: expanded ? 1 : 0,
                  transform: expanded ? "translate(0px, 0px)" : "translate(-5px, 0px)",
                  transition: expanded
                    ? `opacity 200ms ${EASE_OUT} 55ms, transform 240ms ${EASE_OUT} 45ms`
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
}
