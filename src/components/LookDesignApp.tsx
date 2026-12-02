"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { X } from "lucide-react";
import { SPECIMENS, type Specimen } from "@/data/specimens";
import { useSpotlightPlayer } from "@/hooks/useSpotlightPlayer";
import { MESSAGES, type FilterCategory, type Locale } from "@/lib/i18n";
import { SpecimenBench } from "@/components/SpecimenBench";
import { SpecimenModal, type ModalRect } from "@/components/SpecimenModal";
import { LookDesignLogo } from "@/components/LookDesignLogo";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";
import { MorphLabel } from "@/components/MorphLabel";

interface LookDesignAppProps {
  initialSpecimenSlug?: string | null;
}

const LOCALE_STORAGE_KEY = "lookdesign_locale_v1";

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
  const [locale, setLocale] = useState<Locale>("zh-CN");
  const [category, setCategory] = useState<FilterCategory>("all");

  const [activeSpecimen, setActiveSpecimen] = useState<Specimen | null>(() => {
    if (!initialSpecimenSlug) return null;
    return SPECIMENS.find((s) => s.slug === initialSpecimenSlug || s.id === initialSpecimenSlug) ?? null;
  });
  const [modalSourceRect, setModalSourceRect] = useState<ModalRect | null>(null);
  const [headerHeight, setHeaderHeight] = useState(64);

  const invokerRef = useRef<HTMLElement | null>(null);
  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const closeDetailRef = useRef<(() => void) | null>(null);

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
    suspended: Boolean(activeSpecimen),
    videoSpecimenIds,
    scrollContainerRef: feedScrollRef,
  });

  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const update = () => {
      const next = Math.round(el.getBoundingClientRect().height);
      setHeaderHeight((prev) => (prev === next ? prev : next));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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

  const pendingFocusRef = useRef<HTMLElement | null>(null);

  const handleCloseModal = useCallback(() => {
    pendingFocusRef.current = invokerRef.current;
    setActiveSpecimen(null);
    setModalSourceRect(null);
    if (window.location.pathname.startsWith("/s/")) {
      window.history.pushState({}, "", "/");
    }
    invokerRef.current = null;
  }, []);

  useEffect(() => {
    if (activeSpecimen) return;
    const el = pendingFocusRef.current;
    if (!el) return;
    pendingFocusRef.current = null;
    el.focus();
  }, [activeSpecimen]);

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

  const registerClose = useCallback((close: (() => void) | null) => {
    closeDetailRef.current = close;
  }, []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--bg-void)] text-[var(--ink-primary)]">
      {/* Ultra-Clean Header: Wordmark + 4 Pure Category Tabs + Collections + Locale (Zero Fake Login) */}
      <header
        ref={headerRef}
        data-site-header
        className="relative z-[70] shrink-0 bg-[var(--bg-void)]"
        style={{ viewTransitionName: "site-header" }}
      >
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between px-4 sm:px-6 md:grid md:h-16 md:grid-cols-[1fr_auto_1fr] md:flex-nowrap md:px-10">
          {/* Left: 02 Optical Wordmark. Bench chrome — inert while a detail is open. */}
          <div
            className="order-1 flex h-12 items-center md:h-full md:justify-self-start"
            inert={activeSpecimen ? true : undefined}
          >
            <button
              type="button"
              data-testid="site-logo"
              onClick={() => {
                handleCategoryChange("all");
                feedScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
              }}
              aria-label="LookDesign"
              className="inline-flex items-center rounded-[4px] py-1"
            >
              <LookDesignLogo interactive={!activeSpecimen} size="md" />
            </button>
          </div>

          {/* Center: Minimal Optical Dot Filter */}
          <nav
            aria-label="Category filter"
            inert={activeSpecimen ? true : undefined}
            className="no-scrollbar order-3 flex w-full items-center overflow-x-auto px-1 py-2 md:order-2 md:w-auto md:justify-self-center"
          >
            <div className="relative flex items-center gap-6 px-1 md:gap-7">
              {filterTabs.map((tab, idx) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`filter-${tab.id}`}
                    aria-pressed={active}
                    onClick={() => handleCategoryChange(tab.id)}
                    className={`relative flex shrink-0 items-center rounded-[4px] px-1 py-1 text-[13.5px] font-medium transition-colors duration-150 ${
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

          {/* Right: close (while a specimen is open) + quiet locale toggle */}
          <div className="order-2 flex h-12 items-center gap-2 md:order-3 md:h-full md:gap-3 md:justify-self-end">
            {activeSpecimen ? (
              <button
                type="button"
                data-testid="detail-close"
                onClick={() => closeDetailRef.current?.()}
                aria-label={t.close}
                title={t.close}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
              </button>
            ) : null}

            <span inert={activeSpecimen ? true : undefined} className="inline-flex">
              <button
                type="button"
                data-testid="locale-toggle"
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
            </span>
          </div>
        </div>
      </header>

      {/* Dedicated Scrollable Bench Viewport */}
      <div
        className="relative min-h-0 flex-1 overflow-hidden"
        inert={activeSpecimen ? true : undefined}
      >
        <div
          ref={feedScrollRef}
          className="overlay-scroll-native flex h-full flex-col overflow-y-auto overscroll-contain"
        >
          <main className="mx-auto flex w-full max-w-[1520px] flex-1 flex-col px-4 pt-6 pb-20 sm:px-6 md:px-10 md:pt-8 md:pb-24">
            <div className="my-auto w-full">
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
                hiddenCardId={activeSpecimen ? activeSpecimen.id : null}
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

      <SpecimenModal
        specimen={activeSpecimen}
        sourceRect={modalSourceRect}
        getLiveOriginRect={getLiveOriginRect}
        locale={locale}
        headerHeight={headerHeight}
        onRegisterClose={registerClose}
        onRequestClose={handleCloseModal}
      />
    </div>
  );
}
