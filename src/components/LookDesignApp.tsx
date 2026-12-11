"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { SPECIMENS } from "@/data/specimens";
import { useLikes } from "@/hooks/useLikes";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useSpotlightPlayer } from "@/hooks/useSpotlightPlayer";
import {
  MESSAGES,
  type Locale,
  type ViewCategory,
} from "@/lib/i18n";
import { SpecimenBench } from "@/components/SpecimenBench";
import { LookDesignLogo } from "@/components/LookDesignLogo";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";

const LOCALE: Locale = "en-US";
const DEFAULT_CATEGORY: ViewCategory = "all";

type FilterMsgKey =
  | "filterAll"
  | "filterMotion"
  | "filterComponent"
  | "filterLayout"
  | "filterTypography";

const FILTER_ITEMS: readonly { id: ViewCategory; msgKey: FilterMsgKey }[] = [
  { id: "all", msgKey: "filterAll" },
  { id: "motion", msgKey: "filterMotion" },
  { id: "component", msgKey: "filterComponent" },
  { id: "layout", msgKey: "filterLayout" },
  { id: "typography", msgKey: "filterTypography" },
];

const supportsPopover = () =>
  typeof HTMLElement !== "undefined" && Object.hasOwn(HTMLElement.prototype, "popover");

function runSmoothTransition(update: () => void, reducedMotion: boolean) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (!reducedMotion && typeof doc.startViewTransition === "function") {
    doc.startViewTransition(() => flushSync(update));
    return;
  }
  update();
}

export function LookDesignApp() {
  const [category, setCategory] = useState<ViewCategory>(DEFAULT_CATEGORY);
  const [blinkTrigger, setBlinkTrigger] = useState(0);
  const [isWideNav, setIsWideNav] = useState(true);
  const [popoverOpen, setPopoverOpen] = useState(false);

  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const headerInnerRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const navMenuRef = useRef<HTMLUListElement | null>(null);
  const navMenuId = useId();
  const likes = useLikes();
  const reducedMotion = usePrefersReducedMotion();
  const t = MESSAGES[LOCALE];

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

  const handleCategoryChange = useCallback(
    (next: ViewCategory) => {
      setBlinkTrigger((n) => n + 1);
      closeNavPopover();
      const el = feedScrollRef.current;
      if (el && el.scrollTop > 40) {
        if (next !== category) setCategory(next);
        el.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
        return;
      }
      if (next !== category) runSmoothTransition(() => setCategory(next), reducedMotion);
    },
    [category, closeNavPopover, reducedMotion]
  );

  const activeTabItem = FILTER_ITEMS.find((item) => item.id === category) ?? FILTER_ITEMS[0];

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-canvas text-ink">
      <a
        href="#specimen-bench-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-[80] focus:rounded-nav focus:bg-card-hover focus:px-3 focus:py-1.5 focus:text-[0.8125rem] focus:font-medium focus:text-ink"
      >
        {t.skipToContent}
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

          <nav ref={navRef} aria-label={t.categoryFilterLabel}>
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
                {t[activeTabItem.msgKey]}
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
              className="top-nav-menu"
            >
              {FILTER_ITEMS.map(({ id, msgKey }) => {
                const active = category === id;
                const count = categoryCounts[id];
                return (
                  <li key={id} className="w-full">
                    <button
                      type="button"
                      data-testid={`nav-filter-${id}`}
                      aria-pressed={active}
                      onClick={() => handleCategoryChange(id)}
                      className={`group/nav inline-flex h-8 w-full cursor-pointer items-center rounded-nav px-3 text-[0.84375rem] font-medium transition-[background-color,color,transform] duration-150 ease-out enabled:active:scale-[0.97] [@media(pointer:coarse)]:min-h-11 ${
                        active
                          ? "bg-control-hover text-ink"
                          : "text-ink-secondary [@media(hover:hover)]:hover:bg-control [@media(hover:hover)]:hover:text-ink"
                      }`}
                    >
                      <span className="inline-flex items-baseline">
                        <span>{t[msgKey]}</span>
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
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </header>

      <div className="relative z-10 min-h-0 min-w-0 flex-1 overflow-hidden">
        <div
          ref={feedScrollRef}
          tabIndex={0}
          role="region"
          aria-label={t.benchLabel}
          className="overlay-scroll-native h-full overflow-y-auto overscroll-contain scroll-pt-6 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
        >
          <main
            id="specimen-bench-main"
            tabIndex={-1}
            className="bench-rail pt-3 pb-20 focus:outline-none md:pt-4 md:pb-24"
          >
            <h1 className="sr-only">{t.pageHeading}</h1>
            <p role="status" aria-live="polite" className="sr-only">
              {t.specimenCount(filteredSpecimens.length)}
            </p>

            {filteredSpecimens.length === 0 ? (
              <div className="flex min-h-[56vh] flex-col items-center justify-center text-center select-none">
                <p className="text-[0.90625rem] font-medium tracking-[-0.015em] text-ink-secondary">
                  {SPECIMENS.length === 0 ? t.emptyArchiveTitle : t.emptyCategoryTitle(t[activeTabItem.msgKey])}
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
                    <span>{t.backToDefault}</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <SpecimenBench
                specimens={filteredSpecimens}
                locale={LOCALE}
                activeAutoPlayId={spotlight.activeId}
                scrollContainerRef={feedScrollRef}
                isLiked={likes.isLiked}
                onToggleLike={likes.toggleLike}
                registerCard={spotlight.registerCard}
                onCardEnter={spotlight.onCardEnter}
                onCardLeave={spotlight.onCardLeave}
              />
            )}
          </main>
        </div>
        <OverlayScrollbar scrollRef={feedScrollRef} insetY={8} />
      </div>
    </div>
  );
}
