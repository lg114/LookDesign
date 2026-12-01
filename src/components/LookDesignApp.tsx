"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark } from "lucide-react";
import { SPECIMENS, type Specimen } from "@/data/specimens";
import { useCollections } from "@/hooks/useCollections";
import { useSpotlightPlayer } from "@/hooks/useSpotlightPlayer";
import { MESSAGES, type FilterCategory, type Locale } from "@/lib/i18n";
import { MasonrySkeleton, MasonryWall } from "@/components/MasonryWall";
import { SpecimenModal, type ModalRect } from "@/components/SpecimenModal";
import { CollectionsDialog } from "@/components/CollectionsDialog";
import { LookDesignLogo } from "@/components/LookDesignLogo";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";

interface LookDesignAppProps {
  initialSpecimenSlug?: string | null;
}

const LOCALE_STORAGE_KEY = "lookdesign_locale_v1";

export function LookDesignApp({ initialSpecimenSlug = null }: LookDesignAppProps) {
  const [locale, setLocale] = useState<Locale>("zh-CN");
  const [category, setCategory] = useState<FilterCategory>("all");
  const [switchingFilter, setSwitchingFilter] = useState(false);

  const [activeSpecimen, setActiveSpecimen] = useState<Specimen | null>(() => {
    if (!initialSpecimenSlug) return null;
    return SPECIMENS.find((s) => s.slug === initialSpecimenSlug || s.id === initialSpecimenSlug) ?? null;
  });
  const [modalSourceRect, setModalSourceRect] = useState<ModalRect | null>(null);
  const [collectionsOpen, setCollectionsOpen] = useState(false);

  const invokerRef = useRef<HTMLElement | null>(null);
  const filterTimerRef = useRef<number | null>(null);
  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const filterRailRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Record<FilterCategory, HTMLButtonElement | null>>({
    all: null,
    component: null,
    motion: null,
  });
  const [dotX, setDotX] = useState<number | null>(null);
  const [dotAnimated, setDotAnimated] = useState(false);
  const [authHint, setAuthHint] = useState(false);

  const collections = useCollections();

  // Detect browser language or persisted locale
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (stored === "zh-CN" || stored === "en-US") {
        setLocale(stored);
        document.documentElement.lang = stored;
        return;
      }
    } catch {
      // ignore
    }
    const navLang = navigator.language?.toLowerCase() ?? "zh-cn";
    const detected: Locale = navLang.startsWith("zh") ? "zh-CN" : "en-US";
    setLocale(detected);
    document.documentElement.lang = detected;
  }, []);

  const handleSetLocale = useCallback((next: Locale) => {
    setLocale(next);
    document.documentElement.lang = next;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const filteredSpecimens = useMemo(() => {
    if (category === "all") return SPECIMENS;
    return SPECIMENS.filter((s) => s.categories.includes(category));
  }, [category]);

  const videoSpecimenIds = useMemo(
    () => filteredSpecimens.filter((s) => s.hasVideo).map((s) => s.id),
    [filteredSpecimens]
  );

  const spotlight = useSpotlightPlayer({
    suspended: Boolean(activeSpecimen) || collectionsOpen || switchingFilter,
    videoSpecimenIds,
    scrollContainerRef: feedScrollRef,
  });

  // Sync browser back/forward navigation with modal URL
  useEffect(() => {
    const onPopState = () => {
      const match = window.location.pathname.match(/^\/s\/([^/]+)$/);
      if (match) {
        const found = SPECIMENS.find((s) => s.slug === match[1] || s.id === match[1]);
        setModalSourceRect(null);
        setActiveSpecimen(found ?? null);
      } else {
        setActiveSpecimen(null);
        setModalSourceRect(null);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const handleCategoryChange = useCallback((next: FilterCategory) => {
    if (next === category) return;
    if (filterTimerRef.current) window.clearTimeout(filterTimerRef.current);
    setSwitchingFilter(true);
    setCategory(next);
    filterTimerRef.current = window.setTimeout(() => {
      setSwitchingFilter(false);
      filterTimerRef.current = null;
    }, 150);
  }, [category]);

  useEffect(() => {
    return () => {
      if (filterTimerRef.current) window.clearTimeout(filterTimerRef.current);
    };
  }, []);

  // Measure horizontal center of active filter tab for the sliding cobalt optical dot
  useEffect(() => {
    const updateDot = () => {
      const rail = filterRailRef.current;
      const btn = tabButtonRefs.current[category];
      if (!rail || !btn) return;
      const center = btn.offsetLeft + btn.offsetWidth / 2;
      setDotX(center);
    };

    updateDot();
    const raf = requestAnimationFrame(() => {
      updateDot();
      setDotAnimated(true);
    });

    const rail = filterRailRef.current;
    const ro = new ResizeObserver(updateDot);
    if (rail) ro.observe(rail);
    window.addEventListener("resize", updateDot, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", updateDot);
    };
  }, [category, locale]);

  const handleOpenFromCard = useCallback(
    (specimen: Specimen, rect: DOMRect, invoker: HTMLElement) => {
      invokerRef.current = invoker;
      setModalSourceRect({
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      });
      setActiveSpecimen(specimen);
      window.history.pushState({ specimenSlug: specimen.slug }, "", `/s/${specimen.slug}`);
    },
    []
  );

  const handleOpenFromCollections = useCallback((specimen: Specimen) => {
    invokerRef.current = null;
    setModalSourceRect(null);
    setActiveSpecimen(specimen);
    window.history.pushState({ specimenSlug: specimen.slug }, "", `/s/${specimen.slug}`);
  }, []);

  const handleCloseModal = useCallback(() => {
    setActiveSpecimen(null);
    setModalSourceRect(null);
    if (window.location.pathname.startsWith("/s/")) {
      window.history.pushState({}, "", "/");
    }
    invokerRef.current?.focus();
    invokerRef.current = null;
  }, []);

  const getLiveOriginRect = useCallback(
    (specimenId: string): ModalRect | null => {
      const cardEl = spotlight.getCardElement(specimenId);
      if (!cardEl) return null;
      const media = cardEl.querySelector<HTMLElement>("[data-specimen-media]") ?? cardEl;
      const r = media.getBoundingClientRect();
      // Only reverse-flip if card is still reasonably inside viewport
      if (r.bottom < 0 || r.top > window.innerHeight || r.width === 0) {
        return null;
      }
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    },
    [spotlight]
  );

  const t = MESSAGES[locale];

  const filterTabs: { id: FilterCategory; label: string }[] = [
    { id: "all", label: t.filterAll },
    { id: "component", label: t.filterComponent },
    { id: "motion", label: t.filterMotion },
  ];

  const activeCategoryLabel =
    filterTabs.find((tab) => tab.id === category)?.label ?? t.filterAll;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--bg-void)] text-[var(--ink-primary)]">
      {/* Unified Single-Row Top Header (56px on ≥768px; clean 2-row wrap on narrow mobile) */}
      <header className="z-30 shrink-0 border-b border-white/[0.06] bg-[var(--bg-void)]">
        <div className="mx-auto flex max-w-[2240px] flex-wrap items-center justify-between px-3 sm:px-4 md:grid md:h-14 md:grid-cols-[1fr_auto_1fr] md:flex-nowrap md:px-5 xl:px-6 2xl:px-8">
          {/* Left: 02 Optical Wordmark */}
          <div className="order-1 flex h-12 items-center md:h-full md:justify-self-start">
            <button
              type="button"
              onClick={() => {
                handleCategoryChange("all");
                feedScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
              }}
              aria-label="LookDesign"
              className="inline-flex items-center rounded-[4px] py-1"
            >
              <LookDesignLogo interactive size="md" />
            </button>
          </div>

          {/* Center (Desktop) / Second Row (Mobile): Pure 4-Item Single-Level Optical Dot Filter */}
          <nav
            aria-label="Category filter"
            className="no-scrollbar order-3 flex h-10 w-full items-center overflow-x-auto border-t border-white/[0.05] md:order-2 md:h-full md:w-auto md:justify-self-center md:border-t-0"
          >
            <div ref={filterRailRef} className="relative flex h-full items-center gap-5 md:gap-6">
              {filterTabs.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(node) => {
                      tabButtonRefs.current[tab.id] = node;
                    }}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleCategoryChange(tab.id)}
                    className={`group relative flex h-full shrink-0 items-center text-[14px] font-medium transition-colors duration-150 ${
                      active
                        ? "text-[var(--ink-primary)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-body)]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {!active ? (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-[7px] left-1/2 h-[4px] w-[4px] -translate-x-1/2 rounded-full bg-white/30 opacity-0 transition-opacity duration-150 group-hover:opacity-100 md:bottom-[9px]"
                      />
                    ) : null}
                  </button>
                );
              })}

              {/* Sliding Cobalt Optical Dot */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-[6.5px] left-0 h-[4.5px] w-[4.5px] rounded-full bg-[var(--accent-cobalt)] motion-reduce:transition-none md:bottom-[8.5px]"
                style={{
                  opacity: dotX === null ? 0 : 1,
                  transform: `translate3d(${(dotX ?? 0) - 2.25}px, 0, 0)`,
                  transition: dotAnimated
                    ? "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms ease"
                    : "none",
                }}
              />
            </div>
          </nav>

          {/* Right: Compact Bookmark Icon (Mobile) / Bookmark + Label (Desktop) + Sign In */}
          <div className="order-2 flex h-12 items-center gap-2.5 md:order-3 md:h-full md:gap-3.5 md:justify-self-end">
            <button
              type="button"
              onClick={() => setCollectionsOpen(true)}
              aria-label={
                collections.totalSaved > 0
                  ? `${t.collections} (${collections.totalSaved})`
                  : t.collections
              }
              className="relative inline-flex h-8 items-center gap-1.5 rounded-[6px] px-1.5 text-[14px] font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)] tabular-nums"
            >
              <Bookmark
                className="h-[16px] w-[16px] shrink-0"
                strokeWidth={1.6}
                aria-hidden="true"
              />
              <span className="hidden md:inline">{t.collections}</span>
              {collections.totalSaved > 0 ? (
                <>
                  {/* Mobile compact numeric pill next to bookmark icon */}
                  <span className="text-[12px] text-[var(--ink-primary)] md:hidden">
                    {collections.totalSaved}
                  </span>
                  {/* Desktop inline count */}
                  <span className="hidden text-[var(--ink-muted)] md:inline">
                    ({collections.totalSaved})
                  </span>
                </>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthHint(true);
                window.setTimeout(() => setAuthHint(false), 1600);
              }}
              className="inline-flex h-7 items-center rounded-[6px] border border-white/15 bg-[var(--bg-elevated)] px-2.5 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:border-white/30"
            >
              {authHint ? t.comingSoon : t.signIn}
            </button>
          </div>
        </div>
      </header>

      {/* Dedicated Scrollable Masonry Viewport — floating overlay scrollbar lives ONLY here */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div
          ref={feedScrollRef}
          className="overlay-scroll-native flex h-full flex-col overflow-y-auto overscroll-contain"
        >
          <main className="mx-auto w-full max-w-[2240px] flex-1 px-3 pt-4 pb-16 sm:px-4 md:px-5 xl:px-6 2xl:px-8">
            {switchingFilter ? (
              <MasonrySkeleton />
            ) : filteredSpecimens.length === 0 ? (
              <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
                <p className="text-[15px] text-[var(--ink-secondary)]">
                  {t.emptyCategoryTitle(activeCategoryLabel)}
                </p>
                <button
                  type="button"
                  onClick={() => handleCategoryChange("all")}
                  className="mt-4 rounded-[6px] border border-white/15 bg-[var(--bg-elevated)] px-4 py-2 text-[14px] font-medium text-[var(--ink-primary)] hover:border-white/30"
                >
                  {t.viewAllSpecimens}
                </button>
              </div>
            ) : (
              <MasonryWall
                specimens={filteredSpecimens}
                locale={locale}
                activeVideoId={spotlight.activeId}
                hiddenCardId={activeSpecimen && modalSourceRect ? activeSpecimen.id : null}
                isLiked={collections.isLiked}
                onToggleLike={(id) => collections.toggleLike(id)}
                isSaved={collections.isSaved}
                onToggleSave={(id) => collections.toggleSave(id)}
                registerCard={spotlight.registerCard}
                onCardEnter={spotlight.onCardEnter}
                onCardLeave={spotlight.onCardLeave}
                onOpenSpecimen={handleOpenFromCard}
              />
            )}
          </main>

          {/* Minimal Footer with Quiet Bilingual Toggle */}
          <footer className="border-t border-white/[0.06]">
            <div className="mx-auto flex h-14 max-w-[2240px] items-center justify-between px-3 text-[13px] text-[var(--ink-muted)] sm:px-4 md:px-5 xl:px-6 2xl:px-8">
              <LookDesignLogo interactive={false} size="sm" />
              <div className="flex items-center gap-1.5" role="group" aria-label="Language">
                <button
                  type="button"
                  onClick={() => handleSetLocale("zh-CN")}
                  className={`rounded px-1.5 py-0.5 transition-colors ${
                    locale === "zh-CN"
                      ? "font-medium text-[var(--ink-primary)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  中文
                </button>
                <span aria-hidden="true">/</span>
                <button
                  type="button"
                  onClick={() => handleSetLocale("en-US")}
                  className={`rounded px-1.5 py-0.5 transition-colors ${
                    locale === "en-US"
                      ? "font-medium text-[var(--ink-primary)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  EN
                </button>
              </div>
            </div>
          </footer>
        </div>

        {/* Auto-hiding Floating Overlay Scrollbar scoped strictly to card area */}
        <OverlayScrollbar scrollRef={feedScrollRef} insetY={8} />
      </div>

      {/* 180-Degree Flip Floating Specimen Modal */}
      <SpecimenModal
        specimen={activeSpecimen}
        sourceRect={modalSourceRect}
        getLiveOriginRect={getLiveOriginRect}
        locale={locale}
        isLiked={activeSpecimen ? collections.isLiked(activeSpecimen.id) : false}
        isSaved={activeSpecimen ? collections.isSaved(activeSpecimen.id) : false}
        onToggleLike={() => {
          if (activeSpecimen) collections.toggleLike(activeSpecimen.id);
        }}
        onToggleSave={() => {
          if (activeSpecimen) collections.toggleSave(activeSpecimen.id);
        }}
        onRequestClose={handleCloseModal}
      />

      {/* LocalStorage Collections Panel */}
      <CollectionsDialog
        open={collectionsOpen}
        locale={locale}
        specimens={SPECIMENS}
        savedIds={collections.savedIds}
        onClose={() => setCollectionsOpen(false)}
        onRemoveSaved={collections.removeSaved}
        onOpenSpecimen={handleOpenFromCollections}
      />
    </div>
  );
}
