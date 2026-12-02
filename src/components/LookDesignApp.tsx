"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Bookmark } from "lucide-react";
import { SPECIMENS, type Specimen } from "@/data/specimens";
import { useCollections } from "@/hooks/useCollections";
import { useSpotlightPlayer } from "@/hooks/useSpotlightPlayer";
import { MESSAGES, type FilterCategory, type Locale } from "@/lib/i18n";
import { SpecimenBench } from "@/components/SpecimenBench";
import { SpecimenModal, type ModalRect } from "@/components/SpecimenModal";
import { CollectionsDialog } from "@/components/CollectionsDialog";
import { LookDesignLogo } from "@/components/LookDesignLogo";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";
import { MorphLabel } from "@/components/MorphLabel";

interface LookDesignAppProps {
  initialSpecimenSlug?: string | null;
}

const LOCALE_STORAGE_KEY = "lookdesign_locale_v1";

/** Resolve the locale before the first client render so English users don't see a zh-CN flash. */
function getInitialLocale(): Locale {
  if (typeof window === "undefined") return "zh-CN";
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored === "zh-CN" || stored === "en-US") return stored;
  } catch {
    // ignore storage read errors
  }
  const navLang = navigator.language?.toLowerCase() ?? "zh-cn";
  return navLang.startsWith("zh") ? "zh-CN" : "en-US";
}

function runSmoothTransition(update: () => void) {
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const doc = document as Document & {
    startViewTransition?: (callback: () => void) => unknown;
  };
  if (!prefersReduced && typeof doc.startViewTransition === "function") {
    doc.startViewTransition(() => {
      flushSync(update);
    });
    return;
  }
  update();
}

export function LookDesignApp({ initialSpecimenSlug = null }: LookDesignAppProps) {
  const [locale, setLocale] = useState<Locale>(getInitialLocale);
  const [category, setCategory] = useState<FilterCategory>("all");

  const [activeSpecimen, setActiveSpecimen] = useState<Specimen | null>(() => {
    if (!initialSpecimenSlug) return null;
    return SPECIMENS.find((s) => s.slug === initialSpecimenSlug || s.id === initialSpecimenSlug) ?? null;
  });
  const [modalSourceRect, setModalSourceRect] = useState<ModalRect | null>(null);
  const [collectionsOpen, setCollectionsOpen] = useState(false);

  const invokerRef = useRef<HTMLElement | null>(null);
  const feedScrollRef = useRef<HTMLDivElement | null>(null);

  const collections = useCollections();

  // Keep <html lang> in sync with the active locale (initial locale is resolved before the
  // first client render from localStorage / navigator.language to avoid a post-hydration swap).
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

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
    suspended: Boolean(activeSpecimen) || collectionsOpen,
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

  const handleCategoryChange = useCallback(
    (next: FilterCategory) => {
      if (next === category) return;
      runSmoothTransition(() => {
        setCategory(next);
      });
    },
    [category]
  );

  const handleOpenFromBench = useCallback(
    (specimen: Specimen, rect: DOMRect, invoker: HTMLElement | null) => {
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
      if (r.bottom < 0 || r.top > window.innerHeight || r.width === 0) {
        return null;
      }
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    },
    [spotlight]
  );

  const t = MESSAGES[locale];

  const filterTabs: { id: FilterCategory; label: string; zh: string; en: string }[] = [
    { id: "all", label: t.filterAll, zh: MESSAGES["zh-CN"].filterAll, en: MESSAGES["en-US"].filterAll },
    { id: "component", label: t.filterComponent, zh: MESSAGES["zh-CN"].filterComponent, en: MESSAGES["en-US"].filterComponent },
    { id: "typography", label: t.filterTypography, zh: MESSAGES["zh-CN"].filterTypography, en: MESSAGES["en-US"].filterTypography },
    { id: "motion", label: t.filterMotion, zh: MESSAGES["zh-CN"].filterMotion, en: MESSAGES["en-US"].filterMotion },
  ];

  const activeCategoryLabel =
    filterTabs.find((tab) => tab.id === category)?.label ?? t.filterAll;

  const validSavedCount = useMemo(
    () => collections.savedIds.filter((id) => SPECIMENS.some((s) => s.id === id)).length,
    [collections.savedIds]
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--bg-void)] text-[var(--ink-primary)]">
      {/* Ultra-Clean Header: Wordmark + 4 Pure Category Tabs + Collections + Locale (Zero Fake Login) */}
      <header
        className="z-30 shrink-0 bg-[var(--bg-void)]"
        style={{ viewTransitionName: "site-header" }}
      >
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between px-4 sm:px-6 md:grid md:h-16 md:grid-cols-[1fr_auto_1fr] md:flex-nowrap md:px-10 min-[1920px]:max-w-[2240px]">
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

          {/* Center: Minimal Optical Dot Filter */}
          <nav
            aria-label="Category filter"
            className="no-scrollbar order-3 flex h-10 w-full items-center overflow-x-auto md:order-2 md:h-full md:w-auto md:justify-self-center"
          >
            <div className="relative flex h-full items-center gap-6 md:gap-7">
              {filterTabs.map((tab, idx) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleCategoryChange(tab.id)}
                    className={`relative flex h-full shrink-0 items-center text-[13.5px] font-medium transition-colors duration-150 ${
                      active
                        ? "text-[var(--ink-primary)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-body)]"
                    }`}
                  >
                    <MorphLabel
                      zh={tab.zh}
                      en={tab.en}
                      lang={locale}
                      delayMs={idx * 22}
                    />
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Right: Collections + Quiet Locale Toggle */}
          <div className="order-2 flex h-12 items-center gap-3 md:order-3 md:h-full md:gap-4 md:justify-self-end">
            <button
              type="button"
              onClick={() => setCollectionsOpen(true)}
              aria-label={
                validSavedCount > 0
                  ? `${t.collections} (${validSavedCount})`
                  : t.collections
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] px-1.5 text-[13.5px] font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)] tabular-nums"
            >
              <Bookmark
                className="h-[15.5px] w-[15.5px] shrink-0"
                strokeWidth={1.6}
                aria-hidden="true"
              />
              <span className="hidden md:inline-flex md:items-baseline">
                <MorphLabel
                  zh={MESSAGES["zh-CN"].collections}
                  en={MESSAGES["en-US"].collections}
                  lang={locale}
                  delayMs={20}
                />
              </span>
              {validSavedCount > 0 ? (
                <>
                  <span className="text-[12px] text-[var(--ink-primary)] md:hidden">
                    {validSavedCount}
                  </span>
                  <span className="hidden text-[var(--ink-muted)] md:inline">
                    ({validSavedCount})
                  </span>
                </>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => handleSetLocale(locale === "zh-CN" ? "en-US" : "zh-CN")}
              aria-label="Toggle language"
              className="inline-flex h-7 w-[34px] shrink-0 items-center justify-center rounded-[6px] font-mono text-[11.5px] text-[var(--ink-muted)] transition-[color,background-color,transform] duration-150 hover:bg-white/[0.06] hover:text-[var(--ink-primary)] active:scale-[0.94]"
            >
              <MorphLabel
                zh="EN"
                en="中"
                lang={locale}
                easeWidth={false}
                align="center"
                className="w-full"
              />
            </button>
          </div>
        </div>
      </header>

      {/* Dedicated Scrollable Bench Viewport */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {/* Scrollable Bench viewport: focusable so keyboard users can scroll (arrow/PageDown)
            before they reach the first card; `body { overflow: hidden }` otherwise traps them. */}
        <div
          ref={feedScrollRef}
          tabIndex={0}
          role="region"
          aria-label={t.benchLabel}
          className="overlay-scroll-native flex h-full flex-col overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-cobalt)]"
        >
          <main className="mx-auto flex w-full max-w-[1520px] flex-1 flex-col px-4 pt-6 pb-20 sm:px-6 md:px-10 md:pt-8 md:pb-24 min-[1920px]:max-w-[2240px]">
            <div className="w-full">
            {filteredSpecimens.length === 0 ? (
              <div className="flex min-h-[55vh] flex-col items-center justify-center text-center">
                <p className="text-[14px] text-[var(--ink-muted)]">
                  {SPECIMENS.length === 0
                    ? t.emptyArchiveTitle
                    : t.emptyCategoryTitle(activeCategoryLabel)}
                </p>
                {SPECIMENS.length > 0 && category !== "all" ? (
                  <button
                    type="button"
                    onClick={() => handleCategoryChange("all")}
                    className="mt-4 rounded-[6px] border border-white/15 bg-[var(--bg-elevated)] px-4 py-2 text-[13.5px] font-medium text-[var(--ink-primary)] hover:border-white/30"
                  >
                    {t.viewAllSpecimens}
                  </button>
                ) : null}
              </div>
            ) : (
              <SpecimenBench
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
                onOpenSpecimen={handleOpenFromBench}
              />
            )}
            </div>
          </main>
        </div>

        {/* Auto-hiding Floating Overlay Scrollbar scoped strictly to bench area */}
        <OverlayScrollbar scrollRef={feedScrollRef} insetY={8} />
      </div>

      {/* Focused Stage Modal + Floating HUD Dock + 180-deg Flip to SKILL.md */}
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
