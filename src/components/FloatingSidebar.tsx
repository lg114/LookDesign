"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  ChevronLeft,
  Hash,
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

// Row geometry aligned with CollapsibleSidebar (LD-015)
const ROW_H = 34;
const ROW_GAP = 2;
const ROW_STEP = ROW_H + ROW_GAP;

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
  onOpenMobile: () => void;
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
  onOpenMobile,
  onCloseMobile,
  onThemeChange,
}: FloatingSidebarProps) {
  const navId = useId();
  const expanded = !collapsed;
  const [canAnimateWidth, setCanAnimateWidth] = useState(false);
  const [mobileMounted, setMobileMounted] = useState(mobileOpen);
  const [mobileVisible, setMobileVisible] = useState(mobileOpen);

  const desktopSearchRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchRef = useRef<HTMLInputElement | null>(null);
  const desktopNavBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const mobileNavBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const desktopThemeSlotRef = useRef<HTMLSpanElement | null>(null);
  const mobileThemeSlotRef = useRef<HTMLSpanElement | null>(null);
  const pendingFocusSearchRef = useRef(false);
  const pendingMobileFocusRef = useRef(false);

  // Enable width transition after first paint so initial localStorage hydration never flashes.
  useEffect(() => {
    const id = requestAnimationFrame(() => setCanAnimateWidth(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // Two-phase mount for smooth mobile drawer slide-in / slide-out transitions
  useEffect(() => {
    if (mobileOpen) {
      setMobileMounted(true);
      const id = requestAnimationFrame(() => setMobileVisible(true));
      return () => cancelAnimationFrame(id);
    }
    setMobileVisible(false);
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setMobileMounted(false), reduced ? 0 : 220);
    return () => window.clearTimeout(timer);
  }, [mobileOpen]);

  // Focus search input after expanding from collapsed icon click
  useEffect(() => {
    if (expanded && pendingFocusSearchRef.current) {
      pendingFocusSearchRef.current = false;
      requestAnimationFrame(() => desktopSearchRef.current?.focus());
    }
  }, [expanded]);

  // Focus mobile search input when opened via Cmd/Ctrl+K or /
  useEffect(() => {
    if (mobileOpen && pendingMobileFocusRef.current) {
      pendingMobileFocusRef.current = false;
      requestAnimationFrame(() => mobileSearchRef.current?.focus());
    }
  }, [mobileOpen]);

  // Global Cmd/Ctrl+K and `/` shortcuts focus sidebar search (and open mobile drawer if closed)
  useEffect(() => {
    const focusSearch = () => {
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
        mobileSearchRef.current?.select();
      } else {
        pendingMobileFocusRef.current = true;
        onOpenMobile();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        focusSearch();
        return;
      }
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        focusSearch();
        return;
      }
      if (e.key === "Escape" && mobileOpen) {
        onCloseMobile();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [collapsed, mobileOpen, onToggleCollapsed, onOpenMobile, onCloseMobile]);

  const handleNavKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>, currentIdx: number, isMobile: boolean) => {
      let nextIdx = -1;
      if (e.key === "ArrowDown") nextIdx = (currentIdx + 1) % NAV_ITEMS.length;
      else if (e.key === "ArrowUp") nextIdx = (currentIdx - 1 + NAV_ITEMS.length) % NAV_ITEMS.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = NAV_ITEMS.length - 1;
      if (nextIdx === -1) return;
      e.preventDefault();
      const refs = isMobile ? mobileNavBtnRefs : desktopNavBtnRefs;
      refs.current[nextIdx]?.focus();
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
            className={`relative flex h-[34px] w-full cursor-pointer items-center overflow-hidden rounded-[10px] transition-colors duration-150 focus-within:bg-control-hover [@media(hover:hover)]:hover:bg-control-hover ${
              !isOpen && searchQuery.trim() ? "bg-control-hover" : "bg-control"
            }`}
          >
            <button
              type="button"
              data-testid={!isMobile && !isOpen ? "sidebar-search-expand" : undefined}
              tabIndex={isOpen ? -1 : 0}
              aria-label={
                !isOpen && searchQuery.trim()
                  ? `Searching "${searchQuery.trim()}" — click to edit`
                  : "Search demos"
              }
              title={
                isOpen
                  ? undefined
                  : searchQuery.trim()
                    ? `Search: "${searchQuery.trim()}"`
                    : "Search"
              }
              onClick={(e) => {
                e.stopPropagation();
                if (!isOpen) {
                  pendingFocusSearchRef.current = true;
                  onToggleCollapsed();
                } else {
                  inputRef.current?.focus();
                }
              }}
              className={`relative inline-flex h-[34px] w-9 shrink-0 cursor-pointer items-center justify-center transition-colors duration-150 hover:text-ink ${
                !isOpen && searchQuery.trim() ? "text-ink" : "text-ink-muted"
              }`}
            >
              <Search className="h-[14px] w-[14px]" strokeWidth={1.9} aria-hidden="true" />
              {!isOpen && searchQuery.trim() ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[6px] right-[6px] h-[5px] w-[5px] rounded-full bg-brand"
                />
              ) : null}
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
                  if (e.key === "Escape") {
                    if (searchQuery) {
                      e.stopPropagation();
                      onSearchChange("");
                    } else if (!isMobile) {
                      e.currentTarget.blur();
                    }
                  } else if (e.key === "Enter" && isMobile) {
                    e.currentTarget.blur();
                    onCloseMobile();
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
              ) : null}
            </div>
          </div>
        </div>

        {/* Scrollable middle nav + sliding active pill + interaction tags */}
        <div className="overlay-scroll-native flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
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
                <div key={id} onKeyDown={(e) => handleNavKeyDown(e, idx, isMobile)}>
                  <button
                    ref={(el) => {
                      if (isMobile) mobileNavBtnRefs.current[idx] = el;
                      else desktopNavBtnRefs.current[idx] = el;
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

          {/* Collapsed active-tag cue: completely hidden unless a tag filter is active while collapsed */}
          {!isMobile && !isOpen && activeTag ? (
            <div className="mt-2.5 flex flex-col items-center">
              <div className="mb-2.5 h-px w-full bg-black/[0.06] dark:bg-white/[0.06]" />
              <button
                type="button"
                data-testid="sidebar-collapsed-tag-clear"
                onClick={() => onToggleTag(activeTag)}
                aria-label={`Clear tag filter #${activeTag}`}
                title={`Tag: #${activeTag} — click to clear`}
                className="relative inline-flex h-[34px] w-9 cursor-pointer items-center justify-center rounded-[10px] bg-control-hover text-ink transition-[background-color,transform] duration-150 active:scale-[0.94]"
              >
                <Hash className="h-[14px] w-[14px]" strokeWidth={2} aria-hidden="true" />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[6px] right-[6px] h-[5px] w-[5px] rounded-full bg-brand"
                />
              </button>
            </div>
          ) : null}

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

        {/* Bottom footer: ThemeEclipseToggle locked in the same 36px icon rail; whole row clickable when open */}
        <div className="mt-2 flex h-9 shrink-0 items-center overflow-hidden">
          <span
            ref={isMobile ? mobileThemeSlotRef : desktopThemeSlotRef}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center"
          >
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
          <button
            type="button"
            tabIndex={-1}
            aria-hidden={!isOpen}
            onClick={() => {
              const slot = isMobile ? mobileThemeSlotRef.current : desktopThemeSlotRef.current;
              slot?.querySelector("button")?.click();
            }}
            className="flex h-9 min-w-0 flex-1 cursor-pointer items-center pl-1 text-left text-[12px] font-medium whitespace-nowrap text-ink-secondary transition-colors duration-150 hover:text-ink motion-reduce:!transition-none"
            style={{
              ...labelRevealStyle,
              pointerEvents: isOpen ? "auto" : "none",
            }}
          >
            {theme === "dark" ? "Dark" : "Light"}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Docked Floating-Rounded Island Sidebar (>= 1024px) */}
      <aside
        aria-label="Primary navigation"
        data-testid="desktop-sidebar"
        data-collapsed={collapsed ? "true" : "false"}
        className={`hidden min-w-0 shrink-0 overflow-hidden rounded-card motion-reduce:transition-none lg:block ${
          canAnimateWidth ? "transition-[width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)]" : ""
        } ${expanded ? "w-[216px]" : "w-[58px]"}`}
      >
        {renderIslandBody(false)}
      </aside>

      {/* Mobile / Tablet Floating Rounded Drawer (< 1024px) with smooth scrim fade & island slide */}
      {mobileMounted ? (
        <div
          className="fixed inset-0 z-50 flex p-3 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            aria-hidden="true"
            onClick={onCloseMobile}
            className={`fixed inset-0 bg-black/30 backdrop-blur-[2px] transition-opacity motion-reduce:transition-none dark:bg-black/60 ${
              mobileVisible
                ? "opacity-100 duration-220 ease-out"
                : "opacity-0 duration-180 ease-in"
            }`}
          />
          <aside
            className={`relative z-10 h-full w-[min(264px,82vw)] shadow-[0_12px_36px_-8px_rgba(0,0,0,0.22)] transition-[transform,opacity] motion-reduce:transition-none dark:shadow-none ${
              mobileVisible
                ? "translate-x-0 scale-100 opacity-100 duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                : "-translate-x-6 scale-[0.98] opacity-0 duration-200 ease-out"
            }`}
          >
            {renderIslandBody(true)}
          </aside>
        </div>
      ) : null}
    </>
  );
}
