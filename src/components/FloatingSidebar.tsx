"use client";

import React, { memo, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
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
import {
  COPY,
  QUICK_TAGS,
  getTagLabel,
  type SidebarSection,
} from "@/lib/copy";
import { prefersReducedMotion } from "@/lib/motion";
import { LookDesignLogo } from "@/components/LookDesignLogo";
import { ThemeEclipseToggle } from "@/specimens/theme-eclipse-toggle/ThemeEclipseToggle";

export type { SidebarSection };
export { QUICK_TAGS };

const NAV_ITEMS: readonly {
  id: SidebarSection;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;
}[] = [
  { id: "all", icon: LayoutGrid },
  { id: "motion", icon: Sparkles },
  { id: "component", icon: Layers },
  { id: "layout", icon: PanelLeft },
  { id: "typography", icon: Type },
  { id: "liked", icon: Heart },
];

const ROW_H = 34;
const ROW_GAP = 2;
const ROW_STEP = ROW_H + ROW_GAP;
const DRAWER_EXIT_MS = 300;

type ViewportTier = "mobile" | "tablet" | "desktop";
type DrawerPhase = "closed" | "entering" | "open" | "closing";

export interface FloatingSidebarProps {
  section: SidebarSection;
  counts: Record<SidebarSection, number>;
  activeTag: string | null;
  searchQuery: string;
  collapsed: boolean;
  mobileOpen: boolean;
  theme: "dark" | "light";
  blinkTrigger: number;
  menuTriggerRef?: React.RefObject<HTMLButtonElement | null>;
  onSelectSection: (next: SidebarSection) => void;
  onToggleTag: (tag: string) => void;
  onSearchChange: (next: string) => void;
  onResetAll: () => void;
  onToggleCollapsed: () => void;
  onOpenMobile: () => void;
  onCloseMobile: () => void;
  onThemeChange: (nextIsLight: boolean) => void;
}

interface SidebarBodyProps {
  variant: "docked" | "drawer";
  isOpen: boolean;
  closeOnSelect: boolean;
  navId?: string;
  section: SidebarSection;
  counts: Record<SidebarSection, number>;
  activeTag: string | null;
  searchQuery: string;
  theme: "dark" | "light";
  blinkTrigger: number;
  searchRef: React.RefObject<HTMLInputElement | null>;
  closeBtnRef?: React.RefObject<HTMLButtonElement | null>;
  onSelectSection: (next: SidebarSection) => void;
  onToggleTag: (tag: string) => void;
  onSearchChange: (next: string) => void;
  onResetAll: () => void;
  onPrimaryToggle: () => void;
  onRequestExpandAndSearch: () => void;
  onCloseOverlay: () => void;
  onThemeChange: (nextIsLight: boolean) => void;
}

const SidebarBody = memo(function SidebarBody({
  variant,
  isOpen,
  closeOnSelect,
  navId,
  section,
  counts,
  activeTag,
  searchQuery,
  theme,
  blinkTrigger,
  searchRef,
  closeBtnRef,
  onSelectSection,
  onToggleTag,
  onSearchChange,
  onResetAll,
  onPrimaryToggle,
  onRequestExpandAndSearch,
  onCloseOverlay,
  onThemeChange,
}: SidebarBodyProps) {
  const isDrawer = variant === "drawer";
  const t = COPY;
  const navBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const themeSlotRef = useRef<HTMLSpanElement | null>(null);
  const midScrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollFade, setScrollFade] = useState<{ top: boolean; bottom: boolean }>({
    top: false,
    bottom: false,
  });
  const activeIndex = Math.max(0, NAV_ITEMS.findIndex((item) => item.id === section));

  useEffect(() => {
    const el = midScrollRef.current;
    if (!el) return;
    const sync = () => {
      const top = el.scrollTop > 2;
      const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
      setScrollFade((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    el.addEventListener("scroll", sync, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", sync);
    };
  }, [isOpen, activeTag]);

  const labelRevealStyle: React.CSSProperties = {
    opacity: isOpen ? 1 : 0,
    transform: isOpen ? "translate(0px, 0px)" : "translate(-5px, 0px)",
    transition: isOpen
      ? "opacity 200ms cubic-bezier(0.22, 1, 0.36, 1) 55ms, transform 240ms cubic-bezier(0.22, 1, 0.36, 1) 45ms"
      : "opacity 85ms ease-out 0ms, transform 105ms ease-out 0ms",
  };

  const handleNavKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, idx: number) => {
    let nextIdx = -1;
    if (e.key === "ArrowDown") nextIdx = (idx + 1) % NAV_ITEMS.length;
    else if (e.key === "ArrowUp") nextIdx = (idx - 1 + NAV_ITEMS.length) % NAV_ITEMS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = NAV_ITEMS.length - 1;
    if (nextIdx === -1) return;
    e.preventDefault();
    navBtnRefs.current[nextIdx]?.focus();
  };

  return (
    <div className="flex h-full max-h-full flex-col overflow-hidden rounded-card bg-card px-[11px] pt-3.5 pb-3 select-none">
      {/* Top brand + toggle */}
      <div className="relative mb-3 flex h-9 w-full shrink-0 items-center [@media(max-height:520px)]:mb-2">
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
              if (closeOnSelect) onCloseOverlay();
            }}
            aria-label="LookDesign"
            className="inline-flex cursor-pointer items-center rounded-nav py-1 transition-opacity duration-150 [@media(hover:hover)]:hover:opacity-85"
          >
            <LookDesignLogo interactive={!isDrawer && isOpen} blinkTrigger={blinkTrigger} alwaysFull />
          </button>
        </div>

        {isDrawer ? (
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onCloseOverlay}
            aria-label={t.close}
            className="absolute top-0 right-0 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-control text-ink-secondary transition-[background-color,color,transform] duration-150 active:scale-[0.93] [@media(hover:hover)]:hover:bg-control-hover [@media(hover:hover)]:hover:text-ink"
          >
            <X className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            data-testid={isOpen ? "sidebar-collapse" : "sidebar-expand"}
            aria-expanded={isOpen}
            aria-controls={navId}
            onClick={onPrimaryToggle}
            aria-label={isOpen ? t.collapse : t.expand}
            title={isOpen ? t.collapse : t.expand}
            className={`group/toggle absolute top-0 right-0 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] text-ink transition-[background-color,transform] duration-150 active:scale-[0.93] ${
              isOpen
                ? "bg-control [@media(hover:hover)]:hover:bg-control-hover"
                : "bg-transparent [@media(hover:hover)]:hover:bg-control-hover"
            }`}
          >
            <span
              aria-hidden={isOpen}
              className={`pointer-events-none absolute inset-0 inline-flex items-center justify-center transition-[opacity,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isOpen
                  ? "scale-75 opacity-0"
                  : "scale-100 opacity-100 [@media(hover:hover)]:group-hover/toggle:scale-75 [@media(hover:hover)]:group-hover/toggle:opacity-0"
              }`}
            >
              <LookDesignLogo interactive={!isOpen} blinkTrigger={blinkTrigger} compact />
            </span>

            <ChevronLeft
              className={`h-[15px] w-[15px] transition-[opacity,transform] duration-260 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isOpen
                  ? "rotate-0 scale-100 opacity-100"
                  : "rotate-180 scale-75 opacity-0 [@media(hover:hover)]:group-hover/toggle:scale-100 [@media(hover:hover)]:group-hover/toggle:opacity-100"
              }`}
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {/* Search bar */}
      <div className="mb-3.5 shrink-0 [@media(max-height:520px)]:mb-2">
        <div
          onClick={() => {
            if (!isOpen) onRequestExpandAndSearch();
            else searchRef.current?.focus();
          }}
          className={`relative flex h-[34px] w-full cursor-pointer items-center overflow-hidden rounded-[10px] transition-colors duration-150 focus-within:bg-control-hover [@media(hover:hover)]:hover:bg-control-hover ${
            !isOpen && searchQuery.trim() ? "bg-control-hover" : "bg-control"
          }`}
        >
          <button
            type="button"
            data-testid={!isDrawer && !isOpen ? "sidebar-search-expand" : undefined}
            tabIndex={isOpen ? -1 : 0}
            aria-label={t.search}
            title={isOpen ? undefined : searchQuery.trim() || t.search}
            onClick={(e) => {
              e.stopPropagation();
              if (!isOpen) onRequestExpandAndSearch();
              else searchRef.current?.focus();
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
              ref={searchRef}
              type="search"
              tabIndex={isOpen ? 0 : -1}
              data-testid={isDrawer ? "mobile-sidebar-search" : "sidebar-search"}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  if (searchQuery) {
                    e.stopPropagation();
                    onSearchChange("");
                  } else if (closeOnSelect) {
                    e.currentTarget.blur();
                    onCloseOverlay();
                  } else {
                    e.currentTarget.blur();
                  }
                } else if (e.key === "Enter" && closeOnSelect) {
                  e.currentTarget.blur();
                  onCloseOverlay();
                }
              }}
              placeholder={t.search}
              aria-label={t.search}
              className="min-w-0 flex-1 bg-transparent text-[0.78125rem] leading-none text-ink outline-none placeholder:text-ink-muted [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSearchChange("");
                  searchRef.current?.focus();
                }}
                aria-label={t.clear}
                className="ml-1 inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:text-ink"
              >
                <X className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Scrollable middle nav + sliding active pill + tags (with dynamic short-viewport edge fades) */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={midScrollRef}
          className="overlay-scroll-native flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto pb-2"
        >
          <nav id={navId} aria-label={t.categories} className="relative flex flex-col gap-[2px]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[34px] rounded-[10px] bg-control-hover transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ transform: `translate(0px, ${activeIndex * ROW_STEP}px)` }}
          />

          {NAV_ITEMS.map(({ id, icon: Icon }, idx) => {
            const selected = section === id;
            const label = t.sections[id];
            const count = counts[id];
            return (
              <div key={id} onKeyDown={(e) => handleNavKeyDown(e, idx)}>
                <button
                  ref={(el) => { navBtnRefs.current[idx] = el; }}
                  type="button"
                  data-testid={isDrawer ? `mobile-nav-filter-${id}` : `nav-filter-${id}`}
                  aria-pressed={selected}
                  aria-label={label}
                  title={isOpen ? undefined : `${label} (${count})`}
                  onClick={() => {
                    onSelectSection(id);
                    if (closeOnSelect) onCloseOverlay();
                  }}
                  className={`group/item relative z-10 flex h-[34px] w-full cursor-pointer items-center overflow-hidden rounded-[10px] text-[0.8125rem] transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.98] ${
                    selected
                      ? "font-semibold text-ink"
                      : "font-medium text-ink-secondary [@media(hover:hover)]:hover:bg-control [@media(hover:hover)]:hover:text-ink"
                  }`}
                >
                  <span className="inline-flex h-[34px] w-9 shrink-0 items-center justify-center">
                    <Icon
                      className={`h-[15px] w-[15px] shrink-0 transition-colors duration-150 ${
                        id === "liked" && selected
                          ? "text-liked"
                          : selected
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
                        selected ? "text-ink-secondary" : "text-ink-muted"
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

        {/* Collapsed active-tag cue (grouped with pure space, no divider line) */}
        {!isDrawer && !isOpen && activeTag ? (
          <div className="mt-4 flex flex-col items-center">
            <button
              type="button"
              data-testid="sidebar-collapsed-tag-clear"
              onClick={() => onToggleTag(activeTag)}
              aria-label={t.clearTag(getTagLabel(activeTag))}
              title={`#${getTagLabel(activeTag)}`}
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

        {/* Tag chips (20px pure spacing separates categories from tags, zero divider lines) */}
        <div
          aria-hidden={!isOpen}
          className="mt-5 w-[194px] shrink-0 motion-reduce:!transition-none [@media(max-height:520px)]:mt-3.5"
          style={{
            ...labelRevealStyle,
            pointerEvents: isOpen ? "auto" : "none",
          }}
        >
          <div className="flex flex-wrap gap-1.5 px-1 pb-2" role="group" aria-label={t.tags}>
            {QUICK_TAGS.map((tag) => {
              const selected = activeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  tabIndex={isOpen ? 0 : -1}
                  data-testid={isDrawer ? `mobile-tag-${tag}` : `sidebar-tag-${tag}`}
                  aria-pressed={selected}
                  onClick={() => {
                    onToggleTag(tag);
                    if (closeOnSelect) onCloseOverlay();
                  }}
                  className={`cursor-pointer rounded-[7px] px-2 py-[5px] text-[11px] leading-none font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.95] ${
                    selected
                      ? "bg-[#141414] text-[#FFFFFF] dark:bg-[#FAFAFA] dark:text-[#0A0A0A]"
                      : "bg-control text-ink-secondary [@media(hover:hover)]:hover:bg-control-hover [@media(hover:hover)]:hover:text-ink"
                  }`}
                >
                  {getTagLabel(tag)}
                </button>
              );
            })}
          </div>
        </div>
        </div>

        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 z-20 h-4 transition-opacity duration-150 motion-reduce:transition-none ${
            scrollFade.top ? "opacity-100" : "opacity-0"
          }`}
          style={{
            background: "linear-gradient(to bottom, var(--surface-card) 0%, transparent 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 h-5 transition-opacity duration-150 motion-reduce:transition-none ${
            scrollFade.bottom ? "opacity-100" : "opacity-0"
          }`}
          style={{
            background: "linear-gradient(to top, var(--surface-card) 0%, transparent 100%)",
          }}
        />
      </div>

      {/* Bottom footer: Theme toggle */}
      <div className="mt-2 flex h-9 shrink-0 items-center overflow-hidden">
        <span
          ref={themeSlotRef}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center"
        >
          <ThemeEclipseToggle
            size="sm"
            variant="subtle"
            viewTransition
            isLight={theme === "light"}
            onChange={onThemeChange}
            data-testid={isDrawer ? "mobile-theme-toggle" : "theme-toggle"}
            title={theme === "dark" ? t.toLight : t.toDark}
          />
        </span>

        <button
          type="button"
          tabIndex={-1}
          aria-hidden={!isOpen}
          onClick={() => themeSlotRef.current?.querySelector("button")?.click()}
          className="flex h-9 min-w-0 flex-1 cursor-pointer items-center pl-1 text-left text-[12px] font-medium whitespace-nowrap text-ink-secondary transition-colors duration-150 hover:text-ink motion-reduce:!transition-none"
          style={{
            ...labelRevealStyle,
            pointerEvents: isOpen ? "auto" : "none",
          }}
        >
          {theme === "dark" ? t.dark : t.light}
        </button>
      </div>
    </div>
  );
});

export const FloatingSidebar = memo(function FloatingSidebar(props: FloatingSidebarProps) {
  const {
    collapsed,
    mobileOpen,
    menuTriggerRef,
    onToggleCollapsed,
    onOpenMobile,
    onCloseMobile,
  } = props;

  const navId = useId();
  const [canAnimateWidth, setCanAnimateWidth] = useState(false);
  const [tier, setTier] = useState<ViewportTier>("desktop");
  const [drawerPhase, setDrawerPhase] = useState<DrawerPhase>("closed");
  const [tabletScrimPhase, setTabletScrimPhase] = useState<DrawerPhase>("closed");

  const dockedSearchRef = useRef<HTMLInputElement | null>(null);
  const drawerSearchRef = useRef<HTMLInputElement | null>(null);
  const drawerCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerPanelRef = useRef<HTMLElement | null>(null);
  const swipeRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTs: 0,
    vx: 0,
    dx: 0,
    locked: false,
  });
  const focusTargetRef = useRef<"none" | "docked-search" | "drawer-search">("none");
  const prevMobileOpenRef = useRef(false);
  const returnFocusElRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const mqDesktop = window.matchMedia("(min-width: 1024px)");
    const mqTablet = window.matchMedia("(min-width: 768px)");
    const sync = () => {
      setTier(mqDesktop.matches ? "desktop" : mqTablet.matches ? "tablet" : "mobile");
    };
    sync();
    mqDesktop.addEventListener("change", sync);
    mqTablet.addEventListener("change", sync);
    return () => {
      mqDesktop.removeEventListener("change", sync);
      mqTablet.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => setCanAnimateWidth(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const isMobileDrawerActive = tier === "mobile" && mobileOpen;
  const isTabletExpanded = tier === "tablet" && mobileOpen;
  const dockedExpanded = tier === "desktop" ? !collapsed : isTabletExpanded;

  // Mobile (< 768px) full off-canvas drawer state machine (double-rAF entry + 300ms slide exit)
  useEffect(() => {
    if (isMobileDrawerActive) {
      if (!prevMobileOpenRef.current && document.activeElement instanceof HTMLElement) {
        returnFocusElRef.current = document.activeElement;
      }
      prevMobileOpenRef.current = true;
      if (prefersReducedMotion()) {
        setDrawerPhase("open");
        return;
      }
      setDrawerPhase("entering");
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setDrawerPhase("open"));
      });
      return () => {
        cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
      };
    }

    let focusRaf = 0;
    const wasOpen = prevMobileOpenRef.current;
    prevMobileOpenRef.current = false;
    if (wasOpen) {
      const target = returnFocusElRef.current ?? menuTriggerRef?.current ?? null;
      returnFocusElRef.current = null;
      focusRaf = requestAnimationFrame(() => {
        focusRaf = 0;
        if (target && target.isConnected) target.focus();
      });
    }
    if (tier !== "mobile" || prefersReducedMotion()) {
      setDrawerPhase("closed");
      return () => {
        if (focusRaf) cancelAnimationFrame(focusRaf);
      };
    }
    setDrawerPhase((p) => (p === "closed" ? "closed" : "closing"));
    const timer = window.setTimeout(() => setDrawerPhase("closed"), DRAWER_EXIT_MS);
    return () => {
      if (focusRaf) cancelAnimationFrame(focusRaf);
      window.clearTimeout(timer);
    };
  }, [isMobileDrawerActive, tier, menuTriggerRef]);

  // Tablet (768–1023px) backdrop scrim smoothly fades behind the in-place expanding 58px -> 216px island
  useEffect(() => {
    if (isTabletExpanded) {
      if (prefersReducedMotion()) {
        setTabletScrimPhase("open");
        return;
      }
      setTabletScrimPhase("entering");
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setTabletScrimPhase("open"));
      });
      return () => {
        cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
      };
    }
    if (tier !== "tablet" || prefersReducedMotion()) {
      setTabletScrimPhase("closed");
      return;
    }
    setTabletScrimPhase((p) => (p === "closed" ? "closed" : "closing"));
    const timer = window.setTimeout(() => setTabletScrimPhase("closed"), 260);
    return () => window.clearTimeout(timer);
  }, [isTabletExpanded, tier]);

  // Focus handoff for docked island (Desktop expand + Tablet in-place expand)
  useEffect(() => {
    if (dockedExpanded && focusTargetRef.current === "docked-search") {
      focusTargetRef.current = "none";
      const id = requestAnimationFrame(() => {
        dockedSearchRef.current?.focus();
        dockedSearchRef.current?.select();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [dockedExpanded]);

  // Focus handoff for Mobile drawer
  useEffect(() => {
    if (drawerPhase !== "open") return;
    const id = requestAnimationFrame(() => {
      if (focusTargetRef.current === "drawer-search") {
        focusTargetRef.current = "none";
        drawerSearchRef.current?.focus();
        drawerSearchRef.current?.select();
      } else {
        drawerCloseBtnRef.current?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(id);
  }, [drawerPhase]);

  const handleDockedToggle = useCallback(() => {
    if (tier === "tablet") {
      if (mobileOpen) onCloseMobile();
      else onOpenMobile();
    } else {
      onToggleCollapsed();
    }
  }, [tier, mobileOpen, onCloseMobile, onOpenMobile, onToggleCollapsed]);

  const handleDockedExpandAndSearch = useCallback(() => {
    focusTargetRef.current = "docked-search";
    if (tier === "tablet") onOpenMobile();
    else onToggleCollapsed();
  }, [tier, onOpenMobile, onToggleCollapsed]);

  // Global Cmd/Ctrl+K, `/`, and Escape shortcuts across all 3 viewport tiers
  useEffect(() => {
    const focusSearch = () => {
      if (tier === "desktop") {
        if (collapsed) {
          focusTargetRef.current = "docked-search";
          onToggleCollapsed();
        } else {
          dockedSearchRef.current?.focus();
          dockedSearchRef.current?.select();
        }
      } else if (tier === "tablet") {
        if (mobileOpen) {
          dockedSearchRef.current?.focus();
          dockedSearchRef.current?.select();
        } else {
          focusTargetRef.current = "docked-search";
          onOpenMobile();
        }
      } else if (mobileOpen) {
        drawerSearchRef.current?.focus();
        drawerSearchRef.current?.select();
      } else {
        focusTargetRef.current = "drawer-search";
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
  }, [tier, collapsed, mobileOpen, onToggleCollapsed, onOpenMobile, onCloseMobile]);

  // Continuous touch swipe-left-to-dismiss on Mobile drawer (zero snap-back on release)
  const onDrawerPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "touch") return;
    const now = performance.now();
    swipeRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTs: now,
      vx: 0,
      dx: 0,
      locked: false,
    };
  };

  const onDrawerPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const s = swipeRef.current;
    if (!s.active || e.pointerId !== s.pointerId) return;
    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    if (!s.locked) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        s.active = false;
        return;
      }
      if (dx < -8) s.locked = true;
      else return;
    }
    const now = performance.now();
    const dt = Math.max(1, now - s.lastTs);
    s.vx = (e.clientX - s.lastX) / dt;
    s.lastX = e.clientX;
    s.lastTs = now;
    s.dx = Math.min(0, dx);
    if (drawerPanelRef.current) {
      drawerPanelRef.current.style.transition = "none";
      drawerPanelRef.current.style.transform = `translate(${s.dx.toFixed(1)}px, 0px)`;
    }
  };

  const onDrawerPointerEnd = (e: React.PointerEvent<HTMLElement>) => {
    const s = swipeRef.current;
    if (!s.active || e.pointerId !== s.pointerId) return;
    const shouldClose = s.locked && (s.dx < -64 || s.vx < -0.45);
    s.active = false;
    s.locked = false;
    const panel = drawerPanelRef.current;
    if (panel) {
      panel.style.transition = "";
      if (shouldClose) {
        // Continue straight off-screen from current finger position with zero snap-back
        panel.style.transform = "translate(calc(-100% - 20px), 0px)";
      } else {
        panel.style.transform = "";
      }
    }
    if (shouldClose) onCloseMobile();
  };

  const drawerVisible = drawerPhase === "open";
  const drawerMounted = drawerPhase !== "closed";
  const tabletScrimMounted = tabletScrimPhase !== "closed";
  const tabletScrimVisible = tabletScrimPhase === "open";

  return (
    <>
      {/* Tablet backdrop scrim behind the single in-place expanding island (768px–1023px) */}
      {tabletScrimMounted ? (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className={`fixed inset-0 z-40 hidden bg-black/28 backdrop-blur-[2px] transition-opacity motion-reduce:transition-none md:block lg:hidden dark:bg-black/55 ${
            tabletScrimVisible
              ? "opacity-100 duration-240 ease-out"
              : "opacity-0 duration-220 ease-in"
          }`}
        />
      ) : null}

      {/* Single continuous docked island:
          - Tablet (md: 768–1023px): anchored over reserved 58px rail, smoothly expands 58px <-> 216px in place
          - Desktop (lg: >= 1024px): docked in flow, smoothly expands 58px <-> 216px */}
      <aside
        aria-label={COPY.nav}
        data-testid="desktop-sidebar"
        data-collapsed={dockedExpanded ? "false" : "true"}
        className={`hidden min-w-0 shrink-0 overflow-hidden rounded-card motion-reduce:transition-none md:absolute md:top-4 md:bottom-4 md:left-4 md:z-50 md:block lg:static lg:z-auto lg:h-full ${
          canAnimateWidth
            ? "transition-[width,box-shadow] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            : ""
        } ${dockedExpanded ? "w-[216px]" : "w-[58px]"} ${
          isTabletExpanded ? "shadow-[0_12px_36px_-8px_rgba(0,0,0,0.22)] dark:shadow-none" : ""
        }`}
      >
        <SidebarBody
          variant="docked"
          isOpen={dockedExpanded}
          closeOnSelect={tier === "tablet"}
          navId={navId}
          section={props.section}
          counts={props.counts}
          activeTag={props.activeTag}
          searchQuery={props.searchQuery}
          theme={props.theme}
          blinkTrigger={props.blinkTrigger}
          searchRef={dockedSearchRef}
          onSelectSection={props.onSelectSection}
          onToggleTag={props.onToggleTag}
          onSearchChange={props.onSearchChange}
          onResetAll={props.onResetAll}
          onPrimaryToggle={handleDockedToggle}
          onRequestExpandAndSearch={handleDockedExpandAndSearch}
          onCloseOverlay={onCloseMobile}
          onThemeChange={props.onThemeChange}
        />
      </aside>

      {/* Mobile full-travel slide drawer (< 768px) */}
      {drawerMounted ? (
        <div
          className="fixed inset-0 z-50 flex p-3 pt-[max(12px,env(safe-area-inset-top))] pb-[max(12px,env(safe-area-inset-bottom))] pl-[max(12px,env(safe-area-inset-left))] md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={COPY.nav}
        >
          <div
            aria-hidden="true"
            onClick={onCloseMobile}
            className={`fixed inset-0 bg-black/30 backdrop-blur-[2px] transition-opacity motion-reduce:transition-none dark:bg-black/60 ${
              drawerVisible
                ? "opacity-100 duration-260 ease-out"
                : "opacity-0 duration-240 ease-in"
            }`}
          />
          <aside
            ref={drawerPanelRef}
            onPointerDown={onDrawerPointerDown}
            onPointerMove={onDrawerPointerMove}
            onPointerUp={onDrawerPointerEnd}
            onPointerCancel={onDrawerPointerEnd}
            className={`relative z-10 h-full w-[min(264px,82dvw)] shadow-[0_12px_36px_-8px_rgba(0,0,0,0.22)] transition-transform duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:shadow-none ${
              drawerVisible ? "translate-x-0" : "-translate-x-[calc(100%+20px)]"
            }`}
          >
            <SidebarBody
              variant="drawer"
              isOpen
              closeOnSelect
              section={props.section}
              counts={props.counts}
              activeTag={props.activeTag}
              searchQuery={props.searchQuery}
              theme={props.theme}
              blinkTrigger={props.blinkTrigger}
              searchRef={drawerSearchRef}
              closeBtnRef={drawerCloseBtnRef}
              onSelectSection={props.onSelectSection}
              onToggleTag={props.onToggleTag}
              onSearchChange={props.onSearchChange}
              onResetAll={props.onResetAll}
              onPrimaryToggle={onCloseMobile}
              onRequestExpandAndSearch={onCloseMobile}
              onCloseOverlay={onCloseMobile}
              onThemeChange={props.onThemeChange}
            />
          </aside>
        </div>
      ) : null}
    </>
  );
});
