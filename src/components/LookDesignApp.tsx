"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Menu, X } from "lucide-react";
import { SPECIMENS } from "@/data/specimens";
import { COPY, getTagLabel, type SidebarSection } from "@/lib/copy";
import { useAppPreferences } from "@/hooks/useAppPreferences";
import { useGalleryFilters } from "@/hooks/useGalleryFilters";
import { useLikes } from "@/hooks/useLikes";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useSpotlightPlayer } from "@/hooks/useSpotlightPlayer";
import { SpecimenBench, type SpecimenBenchHandle } from "@/components/SpecimenBench";
import { LookDesignLogo } from "@/components/LookDesignLogo";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";
import { FloatingSidebar } from "@/components/FloatingSidebar";
import { ThemeEclipseToggle } from "@/specimens/theme-eclipse-toggle/ThemeEclipseToggle";

const MOBILE_SECTIONS: readonly SidebarSection[] = [
  "all",
  "motion",
  "component",
  "layout",
  "typography",
  "liked",
];

export function LookDesignApp() {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [blinkTrigger, setBlinkTrigger] = useState(0);

  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const benchRef = useRef<SpecimenBenchHandle | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobilePillRefs = useRef<Partial<Record<SidebarSection, HTMLButtonElement | null>>>({});

  const { likedSet, toggleLike } = useLikes();
  const reducedMotion = usePrefersReducedMotion();
  const { theme, sidebarCollapsed, setTheme, toggleSidebarCollapsed } = useAppPreferences();
  const t = COPY;

  const resetFeedTop = useCallback(() => {
    const el = feedScrollRef.current;
    if (el && el.scrollTop > 0) el.scrollTop = 0;
  }, []);

  const scrollFeedTopSmooth = useCallback(() => {
    const el = feedScrollRef.current;
    if (el && el.scrollTop > 40) {
      el.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
    }
  }, [reducedMotion]);

  const handleBeforeFilter = useCallback(
    (mode: "filter" | "search") => {
      benchRef.current?.captureBeforeFilter(mode);
      resetFeedTop();
    },
    [resetFeedTop]
  );

  const filters = useGalleryFilters({
    likedSet,
    onBeforeTransition: handleBeforeFilter,
  });
  const { selectSection, toggleTag, resetAll, setQuery } = filters;

  const autoPlayIds = useMemo(
    () => filters.filteredSpecimens.filter((s) => s.autoPlay).map((s) => s.id),
    [filters.filteredSpecimens]
  );

  const spotlight = useSpotlightPlayer({
    suspended: reducedMotion || mobileDrawerOpen,
    autoPlayIds,
    scrollContainerRef: feedScrollRef,
  });

  // Auto-close overlay drawer when crossing into desktop breakpoint
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => {
      if (mq.matches) setMobileDrawerOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Keep active mobile category pill scrolled comfortably into view
  useEffect(() => {
    const el = mobilePillRefs.current[filters.section];
    if (el && el.offsetParent !== null) {
      el.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        inline: "nearest",
        block: "nearest",
      });
    }
  }, [filters.section, reducedMotion]);

  const openMobile = useCallback(() => setMobileDrawerOpen(true), []);
  const closeMobile = useCallback(() => setMobileDrawerOpen(false), []);

  const handleSelectSection = useCallback(
    (next: SidebarSection) => {
      setBlinkTrigger((n) => n + 1);
      if (!selectSection(next)) scrollFeedTopSmooth();
    },
    [selectSection, scrollFeedTopSmooth]
  );

  const handleToggleTag = useCallback(
    (tag: string) => {
      setBlinkTrigger((n) => n + 1);
      toggleTag(tag);
    },
    [toggleTag]
  );

  const handleResetAll = useCallback(() => {
    setBlinkTrigger((n) => n + 1);
    if (!resetAll()) scrollFeedTopSmooth();
  }, [resetAll, scrollFeedTopSmooth]);

  const handleToggleLike = useCallback(
    (id: string) => {
      if (filters.section === "liked") {
        benchRef.current?.captureBeforeFilter("filter");
      }
      toggleLike(id);
    },
    [filters.section, toggleLike]
  );

  const emptyMessage = useMemo(() => {
    if (SPECIMENS.length === 0) return t.empty;
    if (filters.normalizedQuery) return t.noMatch(filters.query.trim());
    if (filters.section === "liked" && !filters.tag) return t.noLikes;
    if (filters.tag) return t.noTag(getTagLabel(filters.tag));
    return t.empty;
  }, [filters.normalizedQuery, filters.query, filters.section, filters.tag, t]);

  const emptyStateNode = useMemo(
    () => (
      <div className="flex min-h-[60dvh] flex-col items-center justify-center text-center select-none">
        <p className="text-[0.90625rem] font-medium tracking-[-0.015em] text-ink-secondary">
          {emptyMessage}
        </p>
        {SPECIMENS.length > 0 && filters.hasAnyFilter ? (
          <button
            type="button"
            onClick={handleResetAll}
            className="group/back mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-control px-4 text-[0.8125rem] font-medium text-ink-body transition-[background-color,color,transform] duration-150 ease-out hover:bg-control-hover hover:text-ink active:scale-[0.97] [@media(pointer:coarse)]:min-h-11"
          >
            <ArrowLeft
              className="h-3.5 w-3.5 shrink-0 text-ink-muted transition-[color,transform] duration-150 ease-out group-hover/back:-translate-x-0.5 group-hover/back:text-ink"
              strokeWidth={1.85}
              aria-hidden="true"
            />
            <span>{t.reset}</span>
          </button>
        ) : null}
      </div>
    ),
    [emptyMessage, filters.hasAnyFilter, handleResetAll, t.reset]
  );

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-canvas text-ink md:flex-row">
      <a
        href="#specimen-bench-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-[80] focus:rounded-nav focus:bg-card-hover focus:px-3 focus:py-1.5 focus:text-[0.8125rem] focus:font-medium focus:text-ink"
      >
        {t.skip}
      </a>

      {/* Mobile Compact Top Bar + Single-Row Scrollable Category Rail (< 768px) */}
      <div
        inert={mobileDrawerOpen || undefined}
        className="relative z-20 shrink-0 bg-canvas md:hidden"
      >
        <header className="flex min-h-13 items-center justify-between gap-2 px-3 pt-[env(safe-area-inset-top)] sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              ref={menuTriggerRef}
              type="button"
              data-testid="mobile-menu-trigger"
              onClick={openMobile}
              aria-label={t.menu}
              aria-expanded={mobileDrawerOpen}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[11px] bg-card text-ink-secondary transition-[background-color,color,transform] duration-150 active:scale-[0.94] [@media(hover:hover)]:hover:bg-card-hover [@media(hover:hover)]:hover:text-ink"
            >
              <Menu className="h-[17px] w-[17px]" strokeWidth={1.85} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              aria-label="LookDesign"
              className="inline-flex shrink-0 cursor-pointer items-center rounded-nav py-1"
            >
              <LookDesignLogo interactive={false} blinkTrigger={blinkTrigger} />
            </button>
          </div>

          <div className="flex shrink-0 items-center">
            <ThemeEclipseToggle
              size="sm"
              variant="subtle"
              viewTransition
              isLight={theme === "light"}
              onChange={setTheme}
              data-testid="mobile-header-theme-toggle"
              title={theme === "dark" ? t.toLight : t.toDark}
            />
          </div>
        </header>

        <nav aria-label={t.categories} className="relative">
          <div className="overlay-scroll-native flex h-9 items-center gap-1.5 overflow-x-auto px-3 pr-7 pb-1.5 scroll-px-3 select-none sm:px-5 sm:pr-8">
            {MOBILE_SECTIONS.map((id) => {
              const selected = filters.section === id;
              const count = filters.counts[id];
              return (
                <button
                  key={id}
                  ref={(el) => {
                    mobilePillRefs.current[id] = el;
                  }}
                  type="button"
                  data-testid={`mobile-rail-filter-${id}`}
                  aria-pressed={selected}
                  onClick={() => handleSelectSection(id)}
                  className={`inline-flex h-[30px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12px] leading-none font-medium whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-[0.96] ${
                    selected
                      ? "bg-[#141414] text-[#FFFFFF] dark:bg-[#FAFAFA] dark:text-[#0A0A0A]"
                      : "bg-control text-ink-secondary [@media(hover:hover)]:hover:bg-control-hover [@media(hover:hover)]:hover:text-ink"
                  }`}
                >
                  <span>{t.sections[id]}</span>
                  {count > 0 ? (
                    <span
                      className={`text-[10.5px] font-normal tabular-nums ${
                        selected ? "opacity-65" : "text-ink-muted"
                      }`}
                    >
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-7"
            style={{
              background:
                "linear-gradient(to left, var(--surface-canvas) 0%, color-mix(in srgb, var(--surface-canvas) 75%, transparent) 45%, transparent 100%)",
            }}
          />
        </nav>
      </div>

      {/* Docked Floating-Rounded Island:
          - md (768–1023px): reserves exact 58px+16px slot while island expands 58px <-> 216px in place
          - lg (>= 1024px): flex-sized 58px <-> 216px island */}
      <div className="md:relative md:w-[74px] md:shrink-0 md:py-4 md:pl-4 lg:static lg:flex lg:w-auto lg:py-5 lg:pl-5">
        <FloatingSidebar
          section={filters.section}
          counts={filters.counts}
          activeTag={filters.tag}
          searchQuery={filters.query}
          collapsed={sidebarCollapsed}
          mobileOpen={mobileDrawerOpen}
          theme={theme}
          blinkTrigger={blinkTrigger}
          menuTriggerRef={menuTriggerRef}
          onSelectSection={handleSelectSection}
          onToggleTag={handleToggleTag}
          onSearchChange={setQuery}
          onResetAll={handleResetAll}
          onToggleCollapsed={toggleSidebarCollapsed}
          onOpenMobile={openMobile}
          onCloseMobile={closeMobile}
          onThemeChange={setTheme}
        />
      </div>

      {/* Independent Full-Height Gallery Scroller */}
      <div
        inert={mobileDrawerOpen || undefined}
        className="relative z-10 min-h-0 min-w-0 flex-1 overflow-hidden"
      >
        <div
          ref={feedScrollRef}
          tabIndex={0}
          role="region"
          aria-label={t.gallery}
          className="overlay-scroll-native h-full overflow-y-auto overscroll-contain scroll-pt-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus md:scroll-pt-4 lg:scroll-pt-5"
        >
          <main
            id="specimen-bench-main"
            tabIndex={-1}
            className="mx-auto w-full max-w-[2200px] px-3 pt-2 pb-[calc(4.5rem+env(safe-area-inset-bottom))] focus:outline-none sm:px-5 md:px-4 md:pt-4 lg:px-5 lg:pt-5 lg:pb-24"
          >
            <h1 className="sr-only">LookDesign</h1>
            <p role="status" aria-live="polite" className="sr-only">
              {t.countStatus(filters.filteredSpecimens.length)}
            </p>

            {filters.hasAnyFilter ? (
              <div
                role="region"
                aria-label={t.activeFilters}
                data-testid="active-filter-bar"
                className={`bench-filter-bar-enter mb-3 min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-0.5 select-none md:mb-3.5 md:flex lg:mb-4 ${
                  filters.tag || filters.normalizedQuery ? "flex" : "hidden"
                }`}
              >
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[12px] leading-none font-medium tabular-nums text-ink-muted">
                    {t.countStatus(filters.filteredSpecimens.length)}
                  </span>

                  {filters.section !== "all" ? (
                    <button
                      type="button"
                      onClick={() => handleSelectSection("all")}
                      aria-label={t.removeFilter(t.sections[filters.section])}
                      className="hidden h-7 cursor-pointer items-center gap-1 rounded-full bg-control px-2.5 text-[11.5px] leading-none font-medium text-ink-secondary transition-[background-color,color,transform] duration-150 active:scale-[0.96] md:inline-flex [@media(hover:hover)]:hover:bg-control-hover [@media(hover:hover)]:hover:text-ink"
                    >
                      <span>{t.sections[filters.section]}</span>
                      <X className="h-3 w-3 shrink-0 text-ink-muted" strokeWidth={2.1} aria-hidden="true" />
                    </button>
                  ) : null}

                  {filters.tag ? (
                    <button
                      type="button"
                      onClick={() => handleToggleTag(filters.tag!)}
                      aria-label={t.clearTag(getTagLabel(filters.tag))}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-control px-2.5 text-[11.5px] leading-none font-medium text-ink-secondary transition-[background-color,color,transform] duration-150 active:scale-[0.96] [@media(hover:hover)]:hover:bg-control-hover [@media(hover:hover)]:hover:text-ink [@media(pointer:coarse)]:min-h-8"
                    >
                      <span>#{getTagLabel(filters.tag)}</span>
                      <X className="h-3 w-3 shrink-0 text-ink-muted" strokeWidth={2.1} aria-hidden="true" />
                    </button>
                  ) : null}

                  {filters.normalizedQuery ? (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label={t.removeFilter(filters.query.trim())}
                      className="inline-flex h-7 max-w-[200px] min-w-0 cursor-pointer items-center gap-1 rounded-full bg-control px-2.5 text-[11.5px] leading-none font-medium text-ink-secondary transition-[background-color,color,transform] duration-150 active:scale-[0.96] [@media(hover:hover)]:hover:bg-control-hover [@media(hover:hover)]:hover:text-ink [@media(pointer:coarse)]:min-h-8"
                    >
                      <span className="min-w-0 truncate">“{filters.query.trim()}”</span>
                      <X className="h-3 w-3 shrink-0 text-ink-muted" strokeWidth={2.1} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                {filters.activeFilterCount >= 2 ? (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="inline-flex h-7 shrink-0 cursor-pointer items-center rounded-full px-2 text-[11.5px] leading-none font-medium text-ink-muted transition-colors duration-150 [@media(hover:hover)]:hover:text-ink [@media(pointer:coarse)]:min-h-8"
                  >
                    {t.reset}
                  </button>
                ) : null}
              </div>
            ) : null}

            <SpecimenBench
              benchRef={benchRef}
              specimens={filters.filteredSpecimens}
              activeAutoPlayId={spotlight.activeId}
              scrollContainerRef={feedScrollRef}
              reducedMotion={reducedMotion}
              likedSet={likedSet}
              onToggleLike={handleToggleLike}
              registerCard={spotlight.registerCard}
              onCardEnter={spotlight.onCardEnter}
              onCardLeave={spotlight.onCardLeave}
              emptyState={emptyStateNode}
            />
          </main>
        </div>

        {/* Top edge fade matching sidebar top margin (8px mobile / 16px tablet / 20px desktop) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-2 md:h-4 lg:h-5"
          style={{
            background:
              "linear-gradient(to bottom, var(--surface-canvas) 0%, color-mix(in srgb, var(--surface-canvas) 78%, transparent) 40%, color-mix(in srgb, var(--surface-canvas) 26%, transparent) 76%, transparent 100%)",
          }}
        />

        <OverlayScrollbar scrollRef={feedScrollRef} insetY={8} />
      </div>
    </div>
  );
}
