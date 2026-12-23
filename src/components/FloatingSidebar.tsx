"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef } from "react";
import {
  ChevronLeft,
  Heart,
  Layers,
  LayoutGrid,
  PanelLeft,
  Search,
  Sparkles,
  Type,
  X,
} from "lucide-react";
import type { ViewCategory } from "@/data/specimens";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { LookDesignLogo } from "@/components/LookDesignLogo";
import { ThemeEclipseToggle } from "@/specimens/theme-eclipse-toggle/ThemeEclipseToggle";

export type SidebarSection = ViewCategory | "liked";

export const QUICK_TAGS = ["input", "drag", "button", "list", "toggle", "navigation"] as const;

const NAV_ITEMS: readonly {
  id: SidebarSection;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;
}[] = [
  { id: "all", label: "All", icon: LayoutGrid },
  { id: "motion", label: "Motion", icon: Sparkles },
  { id: "component", label: "Component", icon: Layers },
  { id: "layout", label: "Layout", icon: PanelLeft },
  { id: "typography", label: "Typography", icon: Type },
  { id: "liked", label: "Liked", icon: Heart },
];

// Matches CollapsibleSidebar (LD-015) spring physics & row geometry
const EXPANDED_W = 216;
const COLLAPSED_W = 58;
const ROW_H = 34;
const ROW_GAP = 2;
const ROW_STEP = ROW_H + ROW_GAP;
const SIDEBAR_K = 440;
const SIDEBAR_DAMP = 2 * Math.sqrt(SIDEBAR_K) * 0.84;

export interface FloatingSidebarProps {
  section: SidebarSection;
  counts: Record<SidebarSection, number>;
  activeTag: string | null;
  searchQuery: string;
  collapsed: boolean;
  mobileOpen: boolean;
  theme: "dark" | "light";
  blinkTrigger: number;
  onSelectSection: (next: SidebarSection) => void;
  onToggleTag: (tag: string) => void;
  onSearchChange: (next: string) => void;
  onResetAll: () => void;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
  onThemeChange: (nextIsLight: boolean) => void;
}

export function FloatingSidebar({
  section,
  counts,
  activeTag,
  searchQuery,
  collapsed,
  mobileOpen,
  theme,
  blinkTrigger,
  onSelectSection,
  onToggleTag,
  onSearchChange,
  onResetAll,
  onToggleCollapsed,
  onCloseMobile,
  onThemeChange,
}: FloatingSidebarProps) {
  const navId = useId();
  const reducedMotion = usePrefersReducedMotion();
  const expanded = !collapsed;

  const desktopAsideRef = useRef<HTMLElement | null>(null);
  const desktopSearchRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchRef = useRef<HTMLInputElement | null>(null);
  const navBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pendingFocusSearchRef = useRef(false);

  // 2nd-order spring width physics (identical to LD-015 CollapsibleSidebar)
  const wakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(reducedMotion);
  const hasHydratedWidthRef = useRef(false);
  const physRef = useRef({
    w: expanded ? EXPANDED_W : COLLAPSED_W,
    vel: 0,
    target: expanded ? EXPANDED_W : COLLAPSED_W,
  });

  const applyWidth = useCallback(() => {
    if (desktopAsideRef.current) {
      desktopAsideRef.current.style.width = `${Math.max(COLLAPSED_W, physRef.current.w).toFixed(2)}px`;
    }
  }, []);

  const snapWidth = useCallback(() => {
    physRef.current.w = physRef.current.target;
    physRef.current.vel = 0;
    applyWidth();
  }, [applyWidth]);

  useLayoutEffect(() => {
    if (!hasHydratedWidthRef.current) {
      hasHydratedWidthRef.current = true;
      physRef.current.target = expanded ? EXPANDED_W : COLLAPSED_W;
      snapWidth();
    }
  }, [expanded, snapWidth]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) snapWidth();
  }, [reducedMotion, snapWidth]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = physRef.current;

      if (reducedRef.current) {
        p.w = p.target;
        p.vel = 0;
        applyWidth();
        lastTs = 0;
        return;
      }

      p.vel += ((p.target - p.w) * SIDEBAR_K - p.vel * SIDEBAR_DAMP) * dt;
      p.w += p.vel * dt;

      const done = Math.abs(p.target - p.w) < 0.08 && Math.abs(p.vel) < 0.3;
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
    physRef.current.target = expanded ? EXPANDED_W : COLLAPSED_W;
    if (reducedRef.current) {
      snapWidth();
      return;
    }
    wakeRef.current();
  }, [expanded, snapWidth]);

  // Focus search input after expanding from collapsed icon click
  useEffect(() => {
    if (expanded && pendingFocusSearchRef.current) {
      pendingFocusSearchRef.current = false;
      requestAnimationFrame(() => desktopSearchRef.current?.focus());
    }
  }, [expanded]);

  // Global Cmd/Ctrl+K shortcut focuses sidebar search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (window.innerWidth >= 1024) {
          if (collapsed) {
            pendingFocusSearchRef.current = true;
            onToggleCollapsed();
          } else {
            desktopSearchRef.current?.focus();
            desktopSearchRef.current?.select();
          }
        } else if (mobileOpen) {
          mobileSearchRef.current?.focus();
        }
      } else if (e.key === "Escape" && mobileOpen) {
        onCloseMobile();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [collapsed, mobileOpen, onToggleCollapsed, onCloseMobile]);

  const handleNavKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>, currentIdx: number) => {
      let nextIdx = -1;
      if (e.key === "ArrowDown") nextIdx = (currentIdx + 1) % NAV_ITEMS.length;
      else if (e.key === "ArrowUp") nextIdx = (currentIdx - 1 + NAV_ITEMS.length) % NAV_ITEMS.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = NAV_ITEMS.length - 1;
      if (nextIdx === -1) return;
      e.preventDefault();
      navBtnRefs.current[nextIdx]?.focus();
    },
    []
  );

  const activeIndex = Math.max(0, NAV_ITEMS.findIndex((item) => item.id === section));

  const renderIslandBody = (isMobile: boolean) => {
    const isOpen = isMobile || expanded;
    const inputRef = isMobile ? mobileSearchRef : desktopSearchRef;
    const labelRevealStyle: React.CSSProperties = {
      opacity: isOpen ? 1 : 0,
      transform: isOpen ? "translate(0px, 0px)" : "translate(-5px, 0px)",
      transition: isOpen
        ? "opacity 200ms cubic-bezier(0.22, 1, 0.36, 1) 55ms, transform 240ms cubic-bezier(0.22, 1, 0.36, 1) 45ms"
        : "opacity 85ms ease-out 0ms, transform 105ms ease-out 0ms",
    };

    return (
      <div className="flex h-full flex-col overflow-hidden rounded-card bg-card px-[11px] pt-3.5 pb-3 select-none">
        {/* Top brand + rotating collapse toggle anchored right (exact LD-015 pattern) */}
        <div className="relative mb-3 flex h-9 w-full shrink-0 items-center">
          <div
            aria-hidden={!isOpen}
            className="flex items-center pl-1.5 pr-11 motion-reduce:!transition-none"
            style={{
              opacity: isOpen ? 1 : 0,
              transform: isOpen ? "translate(0px, 0px) scale(1)" : "translate(-6px, 0px) scale(0.92)",
              transition: isOpen
                ? "opacity 210ms cubic-bezier(0.22, 1, 0.36, 1) 60ms, transform 260ms cubic-bezier(0.22, 1, 0.36, 1) 45ms"
                : "opacity 85ms ease-out 0ms, transform 110ms ease-out 0ms",
              pointerEvents: isOpen ? "auto" : "none",
            }}
          >
            <button
              type="button"
              tabIndex={isOpen ? 0 : -1}
              onClick={() => {
                onResetAll();
                if (isMobile) onCloseMobile();
              }}
              aria-label="LookDesign — show all demos"
              className="inline-flex cursor-pointer items-center rounded-nav py-1 transition-opacity duration-150 [@media(hover:hover)]:hover:opacity-85"
            >
              <LookDesignLogo interactive={!isMobile && isOpen} blinkTrigger={blinkTrigger} alwaysFull />
            </button>
          </div>

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="absolute top-0 right-0 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-control text-ink-secondary transition-[background-color,color,transform] duration-150 active:scale-[0.93] [@media(hover:hover)]:hover:bg-control-hover [@media(hover:hover)]:hover:text-ink"
            >
              <X className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              data-testid={expanded ? "sidebar-collapse" : "sidebar-expand"}
              aria-expanded={expanded}
              aria-controls={navId}
              onClick={onToggleCollapsed}
              aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
              title={expanded ? "Collapse sidebar" : "Expand sidebar"}
              className={`group/toggle absolute top-0 right-0 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] text-ink transition-[background-color,transform] duration-150 active:scale-[0.93] ${
                expanded
                  ? "bg-control [@media(hover:hover)]:hover:bg-control-hover"
                  : "bg-transparent [@media(hover:hover)]:hover:bg-control-hover"
              }`}
            >
              {/* Collapsed resting mark: LookDesign tracking eyes (cross-fades to expand chevron on hover) */}
              <span
                aria-hidden={expanded}
                className={`pointer-events-none absolute inset-0 inline-flex items-center justify-center transition-[opacity,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  expanded
                    ? "scale-75 opacity-0"
                    : "scale-100 opacity-100 [@media(hover:hover)]:group-hover/toggle:scale-75 [@media(hover:hover)]:group-hover/toggle:opacity-0"
                }`}
              >
                <LookDesignLogo interactive={!expanded} blinkTrigger={blinkTrigger} compact />
              </span>

              {/* Collapse / Hover-Expand chevron */}
              <ChevronLeft
                className={`h-[15px] w-[15px] transition-[opacity,transform] duration-260 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  expanded
                    ? "rotate-0 scale-100 opacity-100"
                    : "rotate-180 scale-75 opacity-0 [@media(hover:hover)]:group-hover/toggle:scale-100 [@media(hover:hover)]:group-hover/toggle:opacity-100"
                }`}
                strokeWidth={2}
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        {/* Search bar: left icon locked in 36px rail, field smoothly tucks on collapse */}
        <div className="mb-3.5 shrink-0">
          <div
            onClick={() => {
              if (!isOpen) {
                pendingFocusSearchRef.current = true;
                onToggleCollapsed();
              } else {
                inputRef.current?.focus();
              }
            }}
            className="relative flex h-[34px] w-full cursor-pointer items-center overflow-hidden rounded-[10px] bg-control transition-colors duration-150 focus-within:bg-control-hover [@media(hover:hover)]:hover:bg-control-hover"
          >
            <button
              type="button"
              data-testid={!isMobile && !isOpen ? "sidebar-search-expand" : undefined}
              tabIndex={isOpen ? -1 : 0}
              aria-label="Search demos"
              title={isOpen ? undefined : "Search (⌘K)"}
              onClick={(e) => {
                e.stopPropagation();
                if (!isOpen) {
                  pendingFocusSearchRef.current = true;
                  onToggleCollapsed();
                } else {
                  inputRef.current?.focus();
                }
              }}
              className="inline-flex h-[34px] w-9 shrink-0 cursor-pointer items-center justify-center text-ink-muted transition-colors duration-150 hover:text-ink"
            >
              <Search className="h-[14px] w-[14px]" strokeWidth={1.9} aria-hidden="true" />
            </button>

            <div
              aria-hidden={!isOpen}
              className="flex min-w-0 flex-1 items-center pr-2 motion-reduce:!transition-none"
              style={{
                ...labelRevealStyle,
                pointerEvents: isOpen ? "auto" : "none",
              }}
            >
              <input
                ref={inputRef}
                type="search"
                tabIndex={isOpen ? 0 : -1}
                data-testid={isMobile ? "mobile-sidebar-search" : "sidebar-search"}
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && searchQuery) {
                    e.stopPropagation();
                    onSearchChange("");
                  }
                }}
                placeholder="Search…"
                aria-label="Search demos"
                className="min-w-0 flex-1 bg-transparent text-[0.78125rem] leading-none text-ink outline-none placeholder:text-ink-muted [&::-webkit-search-cancel-button]:hidden"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSearchChange("");
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="ml-1 inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:text-ink"
                >
                  <X className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
                </button>
              ) : !isMobile ? (
                <kbd className="pointer-events-none ml-1.5 shrink-0 rounded-[5px] bg-control px-1.5 py-[2px] font-mono text-[10px] leading-none text-ink-muted">
                  ⌘K
                </kbd>
              ) : null}
            </div>
          </div>
        </div>

        {/* Scrollable middle nav + sliding active pill + interaction tags */}
        <div className="overlay-scroll-native flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
          <div
            aria-hidden={!isOpen}
            className="overflow-hidden px-2.5 pb-1.5 text-[10px] font-semibold tracking-[0.06em] whitespace-nowrap text-ink-muted uppercase motion-reduce:!transition-none"
            style={{
              height: isOpen ? "20px" : "0px",
              opacity: isOpen ? 1 : 0,
              transition: isOpen
                ? "height 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms cubic-bezier(0.22, 1, 0.36, 1) 45ms"
                : "height 160ms ease-out 40ms, opacity 80ms ease-out 0ms",
            }}
          >
            Browse
          </div>

          <nav id={isMobile ? undefined : navId} aria-label="Demo categories" className="relative flex flex-col gap-[2px]">
            {/* Continuous sliding vertical active indicator (exact LD-015 feel) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[34px] rounded-[10px] bg-control-hover transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{
                transform: `translate(0px, ${activeIndex * ROW_STEP}px)`,
              }}
            />

            {NAV_ITEMS.map(({ id, label, icon: Icon }, idx) => {
              const isSectionSelected = section === id;
              const count = counts[id];
              return (
                <div key={id} onKeyDown={(e) => handleNavKeyDown(e, idx)}>
                  <button
                    ref={(el) => {
                      if (!isMobile) navBtnRefs.current[idx] = el;
                    }}
                    type="button"
                    data-testid={isMobile ? `mobile-nav-filter-${id}` : `nav-filter-${id}`}
                    aria-pressed={isSectionSelected}
                    aria-label={label}
                    title={isOpen ? undefined : `${label} (${count})`}
                    onClick={() => {
                      onSelectSection(id);
                      if (isMobile) onCloseMobile();
                    }}
                    className={`group/item relative z-10 flex h-[34px] w-full cursor-pointer items-center overflow-hidden rounded-[10px] text-[0.8125rem] transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.98] ${
                      isSectionSelected
                        ? "font-semibold text-ink"
                        : "font-medium text-ink-secondary [@media(hover:hover)]:hover:bg-control [@media(hover:hover)]:hover:text-ink"
                    }`}
                  >
                    {/* Locked 36px icon rail — zero horizontal jump during spring collapse */}
                    <span className="inline-flex h-[34px] w-9 shrink-0 items-center justify-center">
                      <Icon
                        className={`h-[15px] w-[15px] shrink-0 transition-colors duration-150 ${
                          id === "liked" && isSectionSelected
                            ? "text-liked"
                            : isSectionSelected
                              ? "text-ink"
                              : "text-ink-muted [@media(hover:hover)]:group-hover/item:text-ink"
                        }`}
                        strokeWidth={1.85}
                        aria-hidden={true}
                      />
                    </span>

                    <span
                      aria-hidden="true"
                      className="flex min-w-0 flex-1 items-center justify-between pr-2.5 whitespace-nowrap motion-reduce:!transition-none"
                      style={labelRevealStyle}
                    >
                      <span className="truncate">{label}</span>
                      <span
                        className={`ml-2 text-[11px] font-normal tabular-nums ${
                          isSectionSelected ? "text-ink-secondary" : "text-ink-muted"
                        }`}
                      >
                        {count}
                      </span>
                    </span>
                  </button>
                </div>
              );
            })}
          </nav>

          {/* Interaction tag chips: fixed 192px inner container clipped cleanly during collapse */}
          <div
            aria-hidden={!isOpen}
            className="w-[194px] shrink-0 motion-reduce:!transition-none"
            style={{
              ...labelRevealStyle,
              pointerEvents: isOpen ? "auto" : "none",
            }}
          >
            <div className="my-3 h-px bg-black/[0.06] dark:bg-white/[0.06]" />
            <div className="px-2.5 pb-2 text-[10px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
              Interaction
            </div>
            <div className="flex flex-wrap gap-1.5 px-1 pb-2" role="group" aria-label="Interaction tag filters">
              {QUICK_TAGS.map((tag) => {
                const selected = activeTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    tabIndex={isOpen ? 0 : -1}
                    data-testid={isMobile ? `mobile-tag-${tag}` : `sidebar-tag-${tag}`}
                    aria-pressed={selected}
                    onClick={() => {
                      onToggleTag(tag);
                      if (isMobile) onCloseMobile();
                    }}
                    className={`cursor-pointer rounded-[7px] px-2 py-[5px] text-[11px] leading-none font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.95] ${
                      selected
                        ? "bg-[#141414] text-[#FFFFFF] dark:bg-[#FAFAFA] dark:text-[#0A0A0A]"
                        : "bg-control text-ink-secondary [@media(hover:hover)]:hover:bg-control-hover [@media(hover:hover)]:hover:text-ink"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom footer: ThemeEclipseToggle locked in the same 36px icon rail */}
        <div className="mt-2 flex h-9 shrink-0 items-center overflow-hidden">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center">
            <ThemeEclipseToggle
              size="sm"
              variant="subtle"
              viewTransition
              isLight={theme === "light"}
              onChange={onThemeChange}
              data-testid={isMobile ? "mobile-theme-toggle" : "theme-toggle"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            />
          </span>
          <span
            aria-hidden={!isOpen}
            className="pl-1 text-[12px] font-medium whitespace-nowrap text-ink-secondary motion-reduce:!transition-none"
            style={labelRevealStyle}
          >
            {theme === "dark" ? "Dark" : "Light"}
          </span>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Docked Floating-Rounded Island Sidebar (>= 1024px) with LD-015 2nd-order spring width */}
      <aside
        ref={desktopAsideRef}
        aria-label="Primary navigation"
        data-testid="desktop-sidebar"
        data-collapsed={collapsed ? "true" : "false"}
        className={`hidden min-w-0 shrink-0 overflow-hidden rounded-card lg:block ${expanded ? "w-[216px]" : "w-[58px]"}`}
      >
        {renderIslandBody(false)}
      </aside>

      {/* Mobile / Tablet Floating Rounded Drawer (< 1024px) */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 flex p-3 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            aria-hidden="true"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/30 backdrop-blur-[2px] dark:bg-black/60"
          />
          <aside className="relative z-10 h-full w-[min(264px,82vw)] shadow-[0_12px_36px_-8px_rgba(0,0,0,0.22)] dark:shadow-none">
            {renderIslandBody(true)}
          </aside>
        </div>
      ) : null}
    </>
  );
}
