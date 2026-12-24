"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ArrowLeft, Menu } from "lucide-react";
import { SPECIMENS } from "@/data/specimens";
import { useLikes } from "@/hooks/useLikes";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useSpotlightPlayer } from "@/hooks/useSpotlightPlayer";
import { SpecimenBench, type SpecimenBenchHandle } from "@/components/SpecimenBench";
import { LookDesignLogo } from "@/components/LookDesignLogo";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";
import { FloatingSidebar, type SidebarSection } from "@/components/FloatingSidebar";
import { ThemeEclipseToggle } from "@/specimens/theme-eclipse-toggle/ThemeEclipseToggle";

const DEFAULT_SECTION: SidebarSection = "all";
const THEME_KEY = "lookdesign_theme_v1";
const SIDEBAR_KEY = "lookdesign_sidebar_v1";

const SECTION_LABELS: Record<SidebarSection, string> = {
  all: "All",
  motion: "Motion",
  component: "Component",
  layout: "Layout",
  typography: "Typography",
  liked: "Liked",
};

const VALID_SECTIONS = new Set<SidebarSection>([
  "all",
  "motion",
  "component",
  "layout",
  "typography",
  "liked",
]);

function readFiltersFromUrl(): {
  section: SidebarSection;
  tag: string | null;
  query: string;
} {
  if (typeof window === "undefined") {
    return { section: DEFAULT_SECTION, tag: null, query: "" };
  }
  const params = new URLSearchParams(window.location.search);
  const rawSection = params.get("c");
  const section: SidebarSection =
    rawSection && VALID_SECTIONS.has(rawSection as SidebarSection)
      ? (rawSection as SidebarSection)
      : DEFAULT_SECTION;
  const rawTag = params.get("tag")?.trim().toLowerCase() ?? "";
  const tag = rawTag.length > 0 && rawTag.length <= 32 ? rawTag : null;
  const query = (params.get("q") ?? "").slice(0, 80);
  return { section, tag, query };
}

function buildFilterUrl(section: SidebarSection, tag: string | null, query: string): string {
  const params = new URLSearchParams();
  if (section !== DEFAULT_SECTION) params.set("c", section);
  if (tag) params.set("tag", tag);
  if (query.trim()) params.set("q", query.trim());
  const qs = params.toString();
  const base = typeof window !== "undefined" ? window.location.pathname : "/";
  const hash = typeof window !== "undefined" ? window.location.hash : "";
  return `${base}${qs ? `?${qs}` : ""}${hash}`;
}

export function LookDesignApp() {
  const [section, setSection] = useState<SidebarSection>(DEFAULT_SECTION);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [blinkTrigger, setBlinkTrigger] = useState(0);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const benchRef = useRef<SpecimenBenchHandle | null>(null);
  const { isLiked, toggleLike } = useLikes();
  const reducedMotion = usePrefersReducedMotion();

  const syncThemeMeta = useCallback((next: "dark" | "light") => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "light" ? "#f5f5f5" : "#0a0a0a");
  }, []);

  useLayoutEffect(() => {
    const next: "dark" | "light" = document.documentElement.classList.contains("dark") ? "dark" : "light";
    setTheme(next);
    syncThemeMeta(next);
    try {
      if (window.localStorage.getItem(SIDEBAR_KEY) === "collapsed") {
        setSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage errors in private contexts
    }
    const initial = readFiltersFromUrl();
    if (initial.section !== DEFAULT_SECTION) setSection(initial.section);
    if (initial.tag !== null) setActiveTag(initial.tag);
    if (initial.query !== "") setSearchQuery(initial.query);
  }, [syncThemeMeta]);

  const syncUrl = useCallback(
    (
      nextSection: SidebarSection,
      nextTag: string | null,
      nextQuery: string,
      mode: "push" | "replace"
    ) => {
      if (typeof window === "undefined") return;
      const nextUrl = buildFilterUrl(nextSection, nextTag, nextQuery);
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextUrl === currentUrl) return;
      try {
        if (mode === "push") window.history.pushState(null, "", nextUrl);
        else window.history.replaceState(null, "", nextUrl);
      } catch {
        // Ignore restricted history contexts
      }
    },
    []
  );

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY) {
        const next = e.newValue === "light" ? "light" : "dark";
        document.documentElement.classList.toggle("dark", next === "dark");
        syncThemeMeta(next);
        setTheme(next);
      } else if (e.key === SIDEBAR_KEY) {
        setSidebarCollapsed(e.newValue === "collapsed");
      }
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

  const handleToggleCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? "collapsed" : "expanded");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const sectionCounts = useMemo<Record<SidebarSection, number>>(() => {
    const counts: Record<SidebarSection, number> = {
      all: SPECIMENS.length,
      motion: 0,
      component: 0,
      layout: 0,
      typography: 0,
      liked: 0,
    };
    for (const s of SPECIMENS) {
      for (const c of s.categories) counts[c] += 1;
      if (isLiked(s.id)) counts.liked += 1;
    }
    return counts;
  }, [isLiked]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSpecimens = useMemo(() => {
    let list = SPECIMENS;
    if (section === "liked") {
      list = list.filter((s) => isLiked(s.id));
    } else if (section !== "all") {
      list = list.filter((s) => s.categories.includes(section));
    }
    if (activeTag) {
      list = list.filter((s) => s.tags.includes(activeTag));
    }
    if (normalizedQuery) {
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(normalizedQuery) ||
          s.summary.toLowerCase().includes(normalizedQuery) ||
          s.slug.toLowerCase().includes(normalizedQuery) ||
          s.tags.some((t) => t.toLowerCase().includes(normalizedQuery)) ||
          s.categories.some((c) => c.toLowerCase().includes(normalizedQuery))
      );
    }
    return list;
  }, [section, activeTag, normalizedQuery, isLiked]);

  const autoPlayIds = useMemo(
    () => filteredSpecimens.filter((s) => s.autoPlay).map((s) => s.id),
    [filteredSpecimens]
  );

  const spotlight = useSpotlightPlayer({
    suspended: reducedMotion,
    autoPlayIds,
    scrollContainerRef: feedScrollRef,
  });

  const scrollFeedTopSmooth = useCallback(() => {
    const el = feedScrollRef.current;
    if (el && el.scrollTop > 40) {
      el.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
    }
  }, [reducedMotion]);

  const resetFeedTop = useCallback(() => {
    const el = feedScrollRef.current;
    if (el && el.scrollTop > 0) {
      el.scrollTop = 0;
    }
  }, []);

  // Sync filters when user uses Browser Back / Forward
  useEffect(() => {
    const onPopState = () => {
      const next = readFiltersFromUrl();
      benchRef.current?.captureBeforeFilter("filter");
      resetFeedTop();
      setSection(next.section);
      setActiveTag(next.tag);
      setSearchQuery(next.query);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [resetFeedTop]);

  // Auto-close mobile drawer when crossing into desktop breakpoint
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => {
      if (mq.matches) setMobileDrawerOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const handleSelectSection = useCallback(
    (next: SidebarSection) => {
      setBlinkTrigger((n) => n + 1);
      if (next !== section) {
        benchRef.current?.captureBeforeFilter("filter");
        resetFeedTop();
        setSection(next);
        syncUrl(next, activeTag, searchQuery, "push");
      } else {
        scrollFeedTopSmooth();
      }
    },
    [section, activeTag, searchQuery, resetFeedTop, scrollFeedTopSmooth, syncUrl]
  );

  const handleToggleTag = useCallback(
    (tag: string) => {
      setBlinkTrigger((n) => n + 1);
      const nextTag = activeTag === tag ? null : tag;
      benchRef.current?.captureBeforeFilter("filter");
      resetFeedTop();
      setActiveTag(nextTag);
      syncUrl(section, nextTag, searchQuery, "push");
    },
    [section, activeTag, searchQuery, resetFeedTop, syncUrl]
  );

  const handleSearchChange = useCallback(
    (next: string) => {
      benchRef.current?.captureBeforeFilter("search");
      resetFeedTop();
      setSearchQuery(next);
      syncUrl(section, activeTag, next, "replace");
    },
    [section, activeTag, resetFeedTop, syncUrl]
  );

  const handleToggleLike = useCallback(
    (id: string) => {
      if (section === "liked") {
        benchRef.current?.captureBeforeFilter("filter");
      }
      toggleLike(id);
    },
    [section, toggleLike]
  );

  const handleResetAll = useCallback(() => {
    setBlinkTrigger((n) => n + 1);
    const hadFilter = section !== DEFAULT_SECTION || activeTag !== null || searchQuery !== "";
    if (hadFilter) {
      benchRef.current?.captureBeforeFilter("filter");
      resetFeedTop();
      setSection(DEFAULT_SECTION);
      setActiveTag(null);
      setSearchQuery("");
      syncUrl(DEFAULT_SECTION, null, "", "push");
    } else {
      scrollFeedTopSmooth();
    }
  }, [section, activeTag, searchQuery, resetFeedTop, scrollFeedTopSmooth, syncUrl]);

  const hasAnyFilter = section !== DEFAULT_SECTION || activeTag !== null || normalizedQuery !== "";

  const emptyMessage = useMemo(() => {
    if (SPECIMENS.length === 0) return "Nothing here yet";
    if (normalizedQuery) return `No demos matching "${searchQuery.trim()}"`;
    if (section === "liked" && !activeTag) return "No liked demos yet";
    if (activeTag) return `No ${SECTION_LABELS[section].toLowerCase()} demos tagged #${activeTag}`;
    return `Nothing in ${SECTION_LABELS[section]} yet`;
  }, [normalizedQuery, searchQuery, section, activeTag]);

  const emptyStateNode = useMemo(
    () => (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center select-none">
        <p className="text-[0.90625rem] font-medium tracking-[-0.015em] text-ink-secondary">
          {emptyMessage}
        </p>
        {SPECIMENS.length > 0 && hasAnyFilter ? (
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
            <span>Back to All</span>
          </button>
        ) : null}
      </div>
    ),
    [emptyMessage, hasAnyFilter, handleResetAll]
  );

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-canvas text-ink lg:flex-row">
      <a
        href="#specimen-bench-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-[80] focus:rounded-nav focus:bg-card-hover focus:px-3 focus:py-1.5 focus:text-[0.8125rem] focus:font-medium focus:text-ink"
      >
        Skip to main content
      </a>

      {/* Mobile / Tablet Compact Top Bar (< 1024px) */}
      <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-3 bg-canvas px-4 sm:px-6 lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            data-testid="mobile-menu-trigger"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileDrawerOpen}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[11px] bg-card text-ink-secondary transition-[background-color,color,transform] duration-150 active:scale-[0.94] [@media(hover:hover)]:hover:bg-card-hover [@media(hover:hover)]:hover:text-ink"
          >
            <Menu className="h-[17px] w-[17px]" strokeWidth={1.85} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleResetAll}
            aria-label="LookDesign — show all demos"
            className="inline-flex cursor-pointer items-center rounded-nav py-1"
          >
            <LookDesignLogo interactive={false} blinkTrigger={blinkTrigger} alwaysFull />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {hasAnyFilter ? (
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex h-7 max-w-[148px] cursor-pointer items-center gap-1 rounded-full bg-control px-2.5 text-[11.5px] font-medium text-ink-secondary transition-colors duration-150 hover:bg-control-hover hover:text-ink"
            >
              <span className="truncate">
                {normalizedQuery
                  ? `"${searchQuery.trim()}"`
                  : activeTag
                    ? `#${activeTag}`
                    : SECTION_LABELS[section]}
              </span>
              <span className="shrink-0 text-ink-muted">×</span>
            </button>
          ) : null}

          <ThemeEclipseToggle
            size="sm"
            variant="subtle"
            viewTransition
            isLight={theme === "light"}
            onChange={handleThemeChange}
            data-testid="mobile-header-theme-toggle"
            title={theme === "dark" ? "Light mode" : "Dark mode"}
          />
        </div>
      </header>

      {/* Docked Floating-Rounded Island Sidebar (occupies real layout space on desktop, never overlays cards) */}
      <div className="lg:flex lg:shrink-0 lg:py-5 lg:pl-5">
        <FloatingSidebar
          section={section}
          counts={sectionCounts}
          activeTag={activeTag}
          searchQuery={searchQuery}
          collapsed={sidebarCollapsed}
          mobileOpen={mobileDrawerOpen}
          theme={theme}
          blinkTrigger={blinkTrigger}
          onSelectSection={handleSelectSection}
          onToggleTag={handleToggleTag}
          onSearchChange={handleSearchChange}
          onResetAll={handleResetAll}
          onToggleCollapsed={handleToggleCollapsed}
          onOpenMobile={() => setMobileDrawerOpen(true)}
          onCloseMobile={() => setMobileDrawerOpen(false)}
          onThemeChange={handleThemeChange}
        />
      </div>

      {/* Independent Full-Height Gallery Scroller */}
      <div className="relative z-10 min-h-0 min-w-0 flex-1 overflow-hidden">
        <div
          ref={feedScrollRef}
          tabIndex={0}
          role="region"
          aria-label="Interactive UI demos"
          className="overlay-scroll-native h-full overflow-y-auto overscroll-contain scroll-pt-5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
        >
          <main
            id="specimen-bench-main"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1680px] px-4 pt-2 pb-20 focus:outline-none sm:px-6 lg:px-5 lg:pt-5 lg:pb-24"
          >
            <h1 className="sr-only">LookDesign Interactive UI Demos</h1>
            <p role="status" aria-live="polite" className="sr-only">
              {`${filteredSpecimens.length} ${filteredSpecimens.length === 1 ? "demo" : "demos"}`}
            </p>

            <SpecimenBench
              benchRef={benchRef}
              specimens={filteredSpecimens}
              activeAutoPlayId={spotlight.activeId}
              scrollContainerRef={feedScrollRef}
              reducedMotion={reducedMotion}
              isLiked={isLiked}
              onToggleLike={handleToggleLike}
              registerCard={spotlight.registerCard}
              onCardEnter={spotlight.onCardEnter}
              onCardLeave={spotlight.onCardLeave}
              emptyState={emptyStateNode}
            />
          </main>
        </div>

        <OverlayScrollbar scrollRef={feedScrollRef} insetY={8} />
      </div>
    </div>
  );
}
