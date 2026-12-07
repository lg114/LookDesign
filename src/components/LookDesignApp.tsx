"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { SPECIMENS } from "@/data/specimens";
import { useLikes } from "@/hooks/useLikes";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useSpotlightPlayer } from "@/hooks/useSpotlightPlayer";
import { MESSAGES, type FilterCategory, type Locale } from "@/lib/i18n";
import { SpecimenBench } from "@/components/SpecimenBench";
import { LookDesignLogo } from "@/components/LookDesignLogo";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";

const LOCALE: Locale = "en-US";

type FilterMsgKey = "filterAll" | "filterComponent" | "filterLayout" | "filterAnimation" | "filterTypography";

const FILTER_ITEMS: { id: FilterCategory; msgKey: FilterMsgKey }[] = [
  { id: "all", msgKey: "filterAll" },
  { id: "component", msgKey: "filterComponent" },
  { id: "layout", msgKey: "filterLayout" },
  { id: "animation", msgKey: "filterAnimation" },
  { id: "typography", msgKey: "filterTypography" },
];

function runSmoothTransition(update: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && typeof doc.startViewTransition === "function") {
    doc.startViewTransition(() => flushSync(update));
    return;
  }
  update();
}

export function LookDesignApp() {
  const [category, setCategory] = useState<FilterCategory>("all");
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

  useEffect(() => {
    document.documentElement.lang = "en";
    document.documentElement.dataset.ready = "1";
    document.title = "LookDesign";
  }, []);

  // Dynamically measure whether the single nav tree fits inline at the top bar or switches to a native popover
  useEffect(() => {
    const header = headerRef.current;
    const inner = headerInnerRef.current;
    const menu = navMenuRef.current;
    if (!header || !inner || !menu) return;

    const hasNativePopover = Object.hasOwn(HTMLElement.prototype, "popover");
    let currentWide = true;
    let lastHeaderWidth = header.clientWidth;
    let rafId = 0;

    const applyNavMode = (wide: boolean, preserveOpen = false) => {
      currentWide = wide;
      if (wide) {
        if (hasNativePopover && menu.matches(":popover-open")) {
          menu.hidePopover();
        }
        menu.removeAttribute("popover");
        setPopoverOpen(false);
      } else {
        menu.setAttribute("popover", "auto");
        if (hasNativePopover && preserveOpen && !menu.matches(":popover-open")) {
          menu.showPopover();
        }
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

      const wasOpen = hasNativePopover && menu.matches(":popover-open");
      header.classList.add("is-measuring");
      header.classList.add("is-wide");
      if (hasNativePopover) menu.removeAttribute("popover");
      const fitsInline = w >= 540 && inner.scrollWidth <= inner.clientWidth;

      if (!fitsInline) {
        header.classList.remove("is-wide");
      }
      void header.offsetHeight;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => header.classList.remove("is-measuring"));

      if (fitsInline !== currentWide || wasOpen) {
        applyNavMode(fitsInline, wasOpen);
      }
    };

    syncLayout(true);

    const onToggle = (e: Event) => {
      const te = e as ToggleEvent;
      setPopoverOpen(te.newState === "open");
    };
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

  // Fallback light-dismiss only for older browsers lacking native HTML popover support
  useEffect(() => {
    if (!popoverOpen || isWideNav || Object.hasOwn(HTMLElement.prototype, "popover")) return;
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

  const filteredSpecimens = useMemo(
    () => (category === "all" ? SPECIMENS : SPECIMENS.filter((s) => s.categories.includes(category))),
    [category]
  );
  const videoSpecimenIds = useMemo(
    () => filteredSpecimens.filter((s) => s.hasVideo).map((s) => s.id),
    [filteredSpecimens]
  );

  const spotlight = useSpotlightPlayer({
    suspended: reducedMotion,
    videoSpecimenIds,
    scrollContainerRef: feedScrollRef,
  });

  const closeNavPopover = useCallback(() => {
    const menu = navMenuRef.current;
    if (menu && Object.hasOwn(HTMLElement.prototype, "popover") && menu.matches(":popover-open")) {
      menu.hidePopover();
    }
    setPopoverOpen(false);
  }, []);

  const handleCategoryChange = useCallback(
    (next: FilterCategory) => {
      setBlinkTrigger((n) => n + 1);
      closeNavPopover();
      const el = feedScrollRef.current;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (el && el.scrollTop > 40) {
        if (next !== category) setCategory(next);
        el.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
        return;
      }

      if (next !== category) {
        runSmoothTransition(() => setCategory(next));
      }
    },
    [category, closeNavPopover]
  );

  const activeTabItem = FILTER_ITEMS.find((item) => item.id === category) ?? FILTER_ITEMS[0];

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-[var(--bg-void)] text-[var(--ink-primary)]">
      <a
        href="#specimen-bench-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-[80] focus:rounded-[6px] focus:bg-[var(--bg-elevated)] focus:px-3 focus:py-1.5 focus:text-[0.8125rem] focus:font-medium focus:text-[var(--ink-primary)]"
      >
        {t.skipToContent}
      </a>

      {/* Unified Monochrome Top Header */}
      <header ref={headerRef} className={`site-header relative z-20 shrink-0 bg-[var(--bg-void)] ${isWideNav ? "is-wide" : ""}`}>
        <div
          ref={headerInnerRef}
          className="header-inner flex h-16 w-full items-center justify-between gap-6 px-4 sm:px-6 md:px-8 lg:px-10"
        >
          <button
            type="button"
            onClick={() => handleCategoryChange("all")}
            aria-label="LookDesign"
            className="inline-flex cursor-pointer items-center rounded-[8px] py-1 transition-opacity duration-150 [@media(hover:hover)]:hover:opacity-90"
          >
            <LookDesignLogo interactive size="md" blinkTrigger={blinkTrigger} />
          </button>

          <nav ref={navRef} aria-label={t.categoryFilterLabel}>
            <button
              type="button"
              popoverTarget={navMenuId}
              popoverTargetAction="toggle"
              aria-controls={navMenuId}
              aria-expanded={popoverOpen}
              onClick={() => {
                if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
                  setPopoverOpen((prev) => !prev);
                }
              }}
              className="nav-menu-trigger inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] bg-white/[0.08] pl-3 pr-2.5 text-[0.84375rem] font-medium text-[var(--ink-primary)] transition-[background-color,transform] duration-150 [@media(hover:hover)]:hover:bg-white/[0.12] enabled:active:scale-[0.97] [@media(pointer:coarse)]:min-h-11"
            >
              <span>{t[activeTabItem.msgKey]}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-[var(--ink-secondary)] transition-transform duration-150 motion-reduce:transition-none ${popoverOpen ? "rotate-180" : ""}`}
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
                const label = t[msgKey];
                return (
                  <li key={id} className="w-full">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleCategoryChange(id)}
                      className={`inline-flex h-8 w-full cursor-pointer items-center rounded-[8px] px-3.5 text-[0.84375rem] font-medium transition-[background-color,color,transform] duration-150 ease-out enabled:active:scale-[0.97] [@media(pointer:coarse)]:min-h-11 ${
                        active
                          ? "bg-white/[0.11] text-[var(--ink-primary)]"
                          : "text-[var(--ink-secondary)] [@media(hover:hover)]:hover:bg-white/[0.05] [@media(hover:hover)]:hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      <span>{label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </header>

      {/* Main Content Bench */}
      <div className="relative z-10 min-h-0 min-w-0 flex-1 overflow-hidden">
        <div
          ref={feedScrollRef}
          tabIndex={0}
          role="region"
          aria-label={t.benchLabel}
          className="overlay-scroll-native h-full overflow-y-auto overscroll-contain scroll-pt-6 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-cobalt)]"
        >
          <main
            id="specimen-bench-main"
            tabIndex={-1}
            className="w-full px-4 pt-3 pb-20 focus:outline-none sm:px-6 md:px-8 md:pt-4 md:pb-24 lg:px-10"
          >
            <h1 className="sr-only">{t.pageHeading}</h1>
            <p role="status" aria-live="polite" className="sr-only">
              {t.specimenCount(filteredSpecimens.length)}
            </p>

            {filteredSpecimens.length === 0 ? (
              <div className="flex min-h-[56vh] flex-col items-center justify-center text-center select-none">
                <p className="text-[0.90625rem] font-medium tracking-[-0.015em] text-white/55">
                  {SPECIMENS.length === 0 ? t.emptyArchiveTitle : t.emptyCategoryTitle(t[activeTabItem.msgKey])}
                </p>

                {SPECIMENS.length > 0 && category !== "all" ? (
                  <button
                    type="button"
                    onClick={() => handleCategoryChange("all")}
                    className="group/back mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-white/[0.06] px-4 text-[0.8125rem] font-medium text-white/80 transition-[background-color,color,transform] duration-150 ease-out hover:bg-white/[0.11] hover:text-white active:scale-[0.97] [@media(pointer:coarse)]:min-h-11"
                  >
                    <ArrowLeft
                      className="h-3.5 w-3.5 shrink-0 text-white/45 transition-[color,transform] duration-150 ease-out group-hover/back:-translate-x-0.5 group-hover/back:text-white"
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                    <span>{t.viewAllSpecimens}</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <SpecimenBench
                specimens={filteredSpecimens}
                locale={LOCALE}
                activeVideoId={spotlight.activeId}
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
