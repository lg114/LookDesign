"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ArrowLeft, Check, ChevronDown } from "lucide-react";
import { SPECIMENS, type ViewCategory } from "@/data/specimens";
import { useLikes } from "@/hooks/useLikes";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useSpotlightPlayer } from "@/hooks/useSpotlightPlayer";
import { clamp, stepDt, stepSpring } from "@/lib/motion";
import { SpecimenBench } from "@/components/SpecimenBench";
import { LookDesignLogo } from "@/components/LookDesignLogo";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";
import { ThemeEclipseToggle } from "@/specimens/theme-eclipse-toggle/ThemeEclipseToggle";

const DEFAULT_CATEGORY: ViewCategory = "all";
const THEME_KEY = "lookdesign_theme_v1";

const FILTER_ITEMS: readonly { id: ViewCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "motion", label: "Motion" },
  { id: "component", label: "Component" },
  { id: "layout", label: "Layout" },
  { id: "typography", label: "Typography" },
];

const supportsPopover = () =>
  typeof HTMLElement !== "undefined" && Object.hasOwn(HTMLElement.prototype, "popover");

export function LookDesignApp() {
  const [category, setCategory] = useState<ViewCategory>(DEFAULT_CATEGORY);
  const [blinkTrigger, setBlinkTrigger] = useState(0);
  const [isWideNav, setIsWideNav] = useState(true);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const benchWrapRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const headerInnerRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const navMenuRef = useRef<HTMLUListElement | null>(null);
  const navItemRefs = useRef<Array<HTMLLIElement | null>>([]);
  const navBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activePillRef = useRef<HTMLLIElement | null>(null);
  const hoverPillRef = useRef<HTMLLIElement | null>(null);
  const navMenuId = useId();
  const likes = useLikes();
  const reducedMotion = usePrefersReducedMotion();

  const reducedRef = useRef(reducedMotion);
  const isWideRef = useRef(isWideNav);
  const categoryRef = useRef<ViewCategory>(category);

  // Demand-driven 2nd-order spring physics for the desktop sliding active & hover pills
  const pillAnimRef = useRef({
    rafId: 0,
    lastTime: 0,
    ready: false,
    x: 0,
    xVel: 0,
    targetX: 0,
    w: 0,
    wVel: 0,
    targetW: 0,
    hoverVisible: false,
    hx: 0,
    hxVel: 0,
    targetHx: 0,
    hw: 0,
    hwVel: 0,
    targetHw: 0,
    hOp: 0,
    hOpVel: 0,
    targetHOp: 0,
  });

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    isWideRef.current = isWideNav;
  }, [isWideNav]);

  useEffect(() => {
    categoryRef.current = category;
  }, [category]);

  const syncThemeMeta = useCallback((next: "dark" | "light") => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "light" ? "#f5f5f5" : "#0a0a0a");
  }, []);

  useLayoutEffect(() => {
    const next: "dark" | "light" = document.documentElement.classList.contains("dark") ? "dark" : "light";
    setTheme(next);
    syncThemeMeta(next);
  }, [syncThemeMeta]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== THEME_KEY) return;
      const next = e.newValue === "light" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      syncThemeMeta(next);
      setTheme(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [syncThemeMeta]);

  const handleThemeChange = useCallback(
    (nextIsLight: boolean) => {
      const next = nextIsLight ? "light" : "dark";
      document.documentElement.classList.toggle("dark", !nextIsLight);
      syncThemeMeta(next);
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch {
        // Ignore storage errors in private contexts
      }
      setTheme(next);
    },
    [syncThemeMeta]
  );

  const paintPills = useCallback(() => {
    const a = pillAnimRef.current;
    if (activePillRef.current) {
      activePillRef.current.style.transform = `translate3d(${a.x.toFixed(2)}px, 0, 0)`;
      activePillRef.current.style.width = `${Math.max(0, a.w).toFixed(2)}px`;
      activePillRef.current.style.opacity = a.ready && a.w > 0 ? "1" : "0";
    }
    if (hoverPillRef.current) {
      hoverPillRef.current.style.transform = `translate3d(${a.hx.toFixed(2)}px, 0, 0)`;
      hoverPillRef.current.style.width = `${Math.max(0, a.hw).toFixed(2)}px`;
      hoverPillRef.current.style.opacity = clamp(a.hOp, 0, 1).toFixed(3);
    }
  }, []);

  const kickPillLoop = useCallback(() => {
    const a = pillAnimRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, a.lastTime);
      a.lastTime = now;

      if (reducedRef.current) {
        a.x = a.targetX;
        a.xVel = 0;
        a.w = a.targetW;
        a.wVel = 0;
        a.hx = a.targetHx;
        a.hxVel = 0;
        a.hw = a.targetHw;
        a.hwVel = 0;
        a.hOp = a.targetHOp;
        a.hOpVel = 0;
        paintPills();
        a.rafId = 0;
        return;
      }

      const nx = stepSpring(a.x, a.xVel, a.targetX, 420, 31, dt);
      a.x = nx[0];
      a.xVel = nx[1];
      const nw = stepSpring(a.w, a.wVel, a.targetW, 420, 31, dt);
      a.w = nw[0];
      a.wVel = nw[1];

      const nhx = stepSpring(a.hx, a.hxVel, a.targetHx, 460, 34, dt);
      a.hx = nhx[0];
      a.hxVel = nhx[1];
      const nhw = stepSpring(a.hw, a.hwVel, a.targetHw, 460, 34, dt);
      a.hw = nhw[0];
      a.hwVel = nhw[1];
      const nho = stepSpring(a.hOp, a.hOpVel, a.targetHOp, 380, 30, dt);
      a.hOp = nho[0];
      a.hOpVel = nho[1];

      paintPills();

      const settled =
        Math.abs(a.x - a.targetX) < 0.08 &&
        Math.abs(a.xVel) < 0.4 &&
        Math.abs(a.w - a.targetW) < 0.08 &&
        Math.abs(a.wVel) < 0.4 &&
        Math.abs(a.hx - a.targetHx) < 0.08 &&
        Math.abs(a.hxVel) < 0.4 &&
        Math.abs(a.hw - a.targetHw) < 0.08 &&
        Math.abs(a.hwVel) < 0.4 &&
        Math.abs(a.hOp - a.targetHOp) < 0.005 &&
        Math.abs(a.hOpVel) < 0.03;

      if (settled) {
        a.x = a.targetX;
        a.xVel = 0;
        a.w = a.targetW;
        a.wVel = 0;
        a.hx = a.targetHx;
        a.hxVel = 0;
        a.hw = a.targetHw;
        a.hwVel = 0;
        a.hOp = a.targetHOp;
        a.hOpVel = 0;
        paintPills();
        a.rafId = 0;
        return;
      }

      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintPills]);

  const measureActivePill = useCallback(
    (targetCategory: ViewCategory, snap: boolean) => {
      const idx = FILTER_ITEMS.findIndex((item) => item.id === targetCategory);
      const li = idx >= 0 ? navItemRefs.current[idx] : null;
      if (!li || !isWideRef.current) return;
      const w = li.offsetWidth;
      if (w <= 0) return;

      const a = pillAnimRef.current;
      a.targetX = li.offsetLeft;
      a.targetW = w;
      if (snap || !a.ready || reducedRef.current) {
        a.x = li.offsetLeft;
        a.xVel = 0;
        a.w = w;
        a.wVel = 0;
        a.ready = true;
        paintPills();
      } else {
        a.ready = true;
        kickPillLoop();
      }
    },
    [kickPillLoop, paintPills]
  );

  // Snap active pill cleanly on initial mount or when toggling between narrow popover and wide nav
  useLayoutEffect(() => {
    if (isWideNav) {
      measureActivePill(categoryRef.current, true);
    }
  }, [isWideNav, measureActivePill]);

  useEffect(() => {
    const a = pillAnimRef.current;
    const menu = navMenuRef.current;
    let alive = true;

    const ro = menu
      ? new ResizeObserver(() => {
          if (isWideRef.current) measureActivePill(categoryRef.current, true);
        })
      : null;
    if (ro && menu) ro.observe(menu);

    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (alive && isWideRef.current) measureActivePill(categoryRef.current, true);
      });
    }

    return () => {
      alive = false;
      ro?.disconnect();
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, [measureActivePill]);

  // Dynamically measure whether the single nav tree fits inline or switches to a native popover
  useEffect(() => {
    const header = headerRef.current;
    const inner = headerInnerRef.current;
    const menu = navMenuRef.current;
    if (!header || !inner || !menu) return;

    const nativePopover = supportsPopover();
    let currentWide = true;
    let lastHeaderWidth = header.clientWidth;
    let rafId = 0;

    const applyNavMode = (wide: boolean, preserveOpen = false) => {
      currentWide = wide;
      if (wide) {
        if (nativePopover && menu.matches(":popover-open")) menu.hidePopover();
        menu.removeAttribute("popover");
        setPopoverOpen(false);
      } else {
        menu.setAttribute("popover", "auto");
        if (nativePopover && preserveOpen && !menu.matches(":popover-open")) menu.showPopover();
      }
      setIsWideNav(wide);
    };

    const syncLayout = (forceMeasure = false) => {
      const w = header.clientWidth;
      if (!currentWide && !forceMeasure && w <= lastHeaderWidth) {
        lastHeaderWidth = w;
        return;
      }
      lastHeaderWidth = w;

      const wasOpen = nativePopover && menu.matches(":popover-open");
      header.classList.add("is-measuring", "is-wide");
      if (nativePopover) menu.removeAttribute("popover");
      // 540 mirrors the (min-width: 540px) guard in globals.css, which keeps narrow screens in popover mode before hydration
      const fitsInline = w >= 540 && inner.scrollWidth <= inner.clientWidth;
      if (!fitsInline) header.classList.remove("is-wide");

      void header.offsetHeight;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => header.classList.remove("is-measuring"));
      if (fitsInline !== currentWide || wasOpen) applyNavMode(fitsInline, wasOpen);
    };

    syncLayout(true);

    const onToggle = (e: Event) => setPopoverOpen((e as ToggleEvent).newState === "open");
    menu.addEventListener("toggle", onToggle);

    const ro = new ResizeObserver(() => syncLayout(false));
    ro.observe(header);
    ro.observe(menu);

    return () => {
      ro.disconnect();
      menu.removeEventListener("toggle", onToggle);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  // Fallback light-dismiss for browsers lacking native HTML popover support
  useEffect(() => {
    if (!popoverOpen || isWideNav || supportsPopover()) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopoverOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setPopoverOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [popoverOpen, isWideNav]);

  const categoryCounts = useMemo<Record<ViewCategory, number>>(() => {
    const counts: Record<ViewCategory, number> = {
      all: SPECIMENS.length,
      motion: 0,
      component: 0,
      layout: 0,
      typography: 0,
    };
    for (const s of SPECIMENS) {
      for (const c of s.categories) counts[c] += 1;
    }
    return counts;
  }, []);

  const filteredSpecimens = useMemo(
    () => (category === "all" ? SPECIMENS : SPECIMENS.filter((s) => s.categories.includes(category))),
    [category]
  );
  const autoPlayIds = useMemo(
    () => filteredSpecimens.filter((s) => s.autoPlay).map((s) => s.id),
    [filteredSpecimens]
  );

  const spotlight = useSpotlightPlayer({
    suspended: reducedMotion,
    autoPlayIds,
    scrollContainerRef: feedScrollRef,
  });

  const closeNavPopover = useCallback(() => {
    const menu = navMenuRef.current;
    if (menu && supportsPopover() && menu.matches(":popover-open")) menu.hidePopover();
    setPopoverOpen(false);
  }, []);

  const triggerBenchSettle = useCallback(() => {
    if (reducedMotion) return;
    const el = benchWrapRef.current;
    if (!el) return;
    el.classList.remove("bench-settle-anim");
    void el.offsetWidth;
    el.classList.add("bench-settle-anim");
  }, [reducedMotion]);

  const handleCategoryChange = useCallback(
    (next: ViewCategory) => {
      setBlinkTrigger((n) => n + 1);
      closeNavPopover();
      // Hide hover follower smoothly when committing a new tab
      pillAnimRef.current.hoverVisible = false;
      pillAnimRef.current.targetHOp = 0;

      const el = feedScrollRef.current;
      if (next !== category) {
        setCategory(next);
        measureActivePill(next, false);
        triggerBenchSettle();
      } else {
        kickPillLoop();
      }
      if (el && el.scrollTop > 40) {
        el.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
      }
    },
    [category, closeNavPopover, kickPillLoop, measureActivePill, reducedMotion, triggerBenchSettle]
  );

  const handleNavHover = useCallback(
    (idx: number) => {
      if (!isWideRef.current) return;
      const item = FILTER_ITEMS[idx];
      const li = navItemRefs.current[idx];
      const a = pillAnimRef.current;
      if (!item || !li || item.id === categoryRef.current) {
        a.hoverVisible = false;
        a.targetHOp = 0;
        kickPillLoop();
        return;
      }
      const x = li.offsetLeft;
      const w = li.offsetWidth;
      a.targetHx = x;
      a.targetHw = w;
      if (!a.hoverVisible && a.hOp < 0.05) {
        // Snap position before fading in so hover pill never flies across from an old tab
        a.hx = x;
        a.hxVel = 0;
        a.hw = w;
        a.hwVel = 0;
      }
      a.hoverVisible = true;
      a.targetHOp = 1;
      kickPillLoop();
    },
    [kickPillLoop]
  );

  const handleNavLeave = useCallback(() => {
    const a = pillAnimRef.current;
    a.hoverVisible = false;
    a.targetHOp = 0;
    kickPillLoop();
  }, [kickPillLoop]);

  const handleNavKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLUListElement>) => {
      const target = e.target as HTMLElement | null;
      const currentIdx = navBtnRefs.current.findIndex((btn) => btn === target);
      if (currentIdx === -1) return;

      const horizontal = isWideRef.current;
      const prevKey = horizontal ? "ArrowLeft" : "ArrowUp";
      const nextKey = horizontal ? "ArrowRight" : "ArrowDown";

      let nextIdx = -1;
      if (e.key === nextKey) nextIdx = (currentIdx + 1) % FILTER_ITEMS.length;
      else if (e.key === prevKey) nextIdx = (currentIdx - 1 + FILTER_ITEMS.length) % FILTER_ITEMS.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = FILTER_ITEMS.length - 1;

      if (nextIdx === -1) return;
      e.preventDefault();
      navBtnRefs.current[nextIdx]?.focus();
      if (horizontal) {
        handleCategoryChange(FILTER_ITEMS[nextIdx].id);
      }
    },
    [handleCategoryChange]
  );

  const activeTabItem = FILTER_ITEMS.find((item) => item.id === category) ?? FILTER_ITEMS[0];

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-canvas text-ink">
      <a
        href="#specimen-bench-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-[80] focus:rounded-nav focus:bg-card-hover focus:px-3 focus:py-1.5 focus:text-[0.8125rem] focus:font-medium focus:text-ink"
      >
        Skip to main content
      </a>

      <header ref={headerRef} className={`site-header relative z-20 shrink-0 bg-canvas ${isWideNav ? "is-wide" : ""}`}>
        <div
          ref={headerInnerRef}
          className="header-inner bench-rail flex h-16 items-center justify-between gap-6"
        >
          <button
            type="button"
            onClick={() => handleCategoryChange(DEFAULT_CATEGORY)}
            aria-label="LookDesign"
            className="inline-flex cursor-pointer items-center rounded-nav py-1 transition-opacity duration-150 [@media(hover:hover)]:hover:opacity-90"
          >
            <LookDesignLogo interactive blinkTrigger={blinkTrigger} />
          </button>

          <div className="flex items-center gap-2">
          <nav ref={navRef} aria-label="Category filter">
            <button
              type="button"
              popoverTarget={navMenuId}
              popoverTargetAction="toggle"
              aria-controls={navMenuId}
              aria-expanded={popoverOpen}
              onClick={() => {
                if (!supportsPopover()) setPopoverOpen((prev) => !prev);
              }}
              className="nav-menu-trigger inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-nav bg-control pl-3 pr-2.5 text-[0.84375rem] font-medium text-ink transition-[background-color,transform] duration-150 [@media(hover:hover)]:hover:bg-control-hover enabled:active:scale-[0.97] [@media(pointer:coarse)]:min-h-11"
            >
              <span>
                {activeTabItem.label}
                <sup className="ml-[2.5px] -top-[0.38em] text-[0.625rem] leading-none font-normal tabular-nums text-ink-secondary">
                  {categoryCounts[activeTabItem.id]}
                </sup>
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-ink-secondary transition-transform duration-150 motion-reduce:transition-none ${popoverOpen ? "rotate-180" : ""}`}
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </button>

            <ul
              ref={navMenuRef}
              id={navMenuId}
              data-open={popoverOpen ? "true" : "false"}
              onPointerLeave={handleNavLeave}
              onKeyDown={handleNavKeyDown}
              className="top-nav-menu"
            >
              {/* Subtle spring hover follower & active pill (wide desktop nav only) */}
              <li
                ref={hoverPillRef}
                aria-hidden="true"
                className="nav-sliding-pill bg-control will-change-[transform,width,opacity]"
              />
              <li
                ref={activePillRef}
                aria-hidden="true"
                className="nav-sliding-pill bg-control-hover will-change-[transform,width]"
              />

              {FILTER_ITEMS.map(({ id, label }, idx) => {
                const active = category === id;
                const count = categoryCounts[id];
                return (
                  <li
                    key={id}
                    ref={(el) => {
                      navItemRefs.current[idx] = el;
                    }}
                    className="relative z-10 w-full"
                  >
                    <button
                      ref={(el) => {
                        navBtnRefs.current[idx] = el;
                      }}
                      type="button"
                      data-testid={`nav-filter-${id}`}
                      aria-pressed={active}
                      onPointerEnter={(e) => {
                        if (e.pointerType !== "touch") handleNavHover(idx);
                      }}
                      onClick={() => handleCategoryChange(id)}
                      className={`group/nav inline-flex h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-nav px-3 text-[0.84375rem] font-medium transition-[background-color,color,transform] duration-150 ease-out enabled:active:scale-[0.97] [@media(pointer:coarse)]:min-h-11 ${
                        isWideNav
                          ? active
                            ? "text-ink"
                            : "text-ink-secondary [@media(hover:hover)]:hover:text-ink"
                          : active
                            ? "bg-control-hover text-ink"
                            : "text-ink-secondary [@media(hover:hover)]:hover:bg-control [@media(hover:hover)]:hover:text-ink"
                      }`}
                    >
                      <span className="inline-flex items-baseline">
                        <span>{label}</span>
                        <sup
                          className={`ml-[2.5px] -top-[0.38em] text-[0.625rem] leading-none font-normal tabular-nums transition-colors duration-150 ${
                            active
                              ? "text-ink-secondary"
                              : "text-ink-muted [@media(hover:hover)]:group-hover/nav:text-ink-secondary"
                          }`}
                        >
                          {count}
                        </sup>
                      </span>
                      <Check
                        aria-hidden="true"
                        strokeWidth={2}
                        className={`nav-check-icon h-3.5 w-3.5 shrink-0 text-ink-secondary transition-opacity duration-150 ${
                          active ? "opacity-100" : "opacity-0"
                        }`}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <ThemeEclipseToggle
            size="sm"
            variant="subtle"
            viewTransition
            isLight={theme === "light"}
            onChange={handleThemeChange}
            data-testid="theme-toggle"
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            className="[@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
          />
          </div>
        </div>
      </header>

      <div className="relative z-10 min-h-0 min-w-0 flex-1 overflow-hidden">
        <div
          ref={feedScrollRef}
          tabIndex={0}
          role="region"
          aria-label="Interactive UI demos"
          className="overlay-scroll-native h-full overflow-y-auto overscroll-contain scroll-pt-6 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
        >
          <main
            id="specimen-bench-main"
            tabIndex={-1}
            className="bench-rail pt-3 pb-20 focus:outline-none md:pt-4 md:pb-24"
          >
            <h1 className="sr-only">LookDesign Interactive UI Demos</h1>
            <p role="status" aria-live="polite" className="sr-only">
              {`${filteredSpecimens.length} ${filteredSpecimens.length === 1 ? "demo" : "demos"}`}
            </p>

            {filteredSpecimens.length === 0 ? (
              <div className="flex min-h-[56vh] flex-col items-center justify-center text-center select-none">
                <p className="text-[0.90625rem] font-medium tracking-[-0.015em] text-ink-secondary">
                  {SPECIMENS.length === 0
                    ? "Nothing here yet"
                    : `Nothing in ${activeTabItem.label} yet`}
                </p>
                {SPECIMENS.length > 0 && category !== DEFAULT_CATEGORY ? (
                  <button
                    type="button"
                    onClick={() => handleCategoryChange(DEFAULT_CATEGORY)}
                    className="group/back mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-control px-4 text-[0.8125rem] font-medium text-ink-body transition-[background-color,color,transform] duration-150 ease-out hover:bg-control-hover hover:text-ink active:scale-[0.97] [@media(pointer:coarse)]:min-h-11"
                  >
                    <ArrowLeft
                      className="h-3.5 w-3.5 shrink-0 text-ink-muted transition-[color,transform] duration-150 ease-out group-hover/back:-translate-x-0.5 group-hover/back:text-ink"
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                    <span>Back to All</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <div ref={benchWrapRef}>
                <SpecimenBench
                  specimens={filteredSpecimens}
                  activeAutoPlayId={spotlight.activeId}
                  scrollContainerRef={feedScrollRef}
                  isLiked={likes.isLiked}
                  onToggleLike={likes.toggleLike}
                  registerCard={spotlight.registerCard}
                  onCardEnter={spotlight.onCardEnter}
                  onCardLeave={spotlight.onCardLeave}
                />
              </div>
            )}
          </main>
        </div>
        <OverlayScrollbar scrollRef={feedScrollRef} insetY={8} />
      </div>
    </div>
  );
}
