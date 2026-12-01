"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
    { id: "skill", label: t.filterSkill },
    { id: "motion", label: t.filterMotion },
    { id: "visual", label: t.filterVisual },
  ];

  const activeCategoryLabel =
    filterTabs.find((tab) => tab.id === category)?.label ?? t.filterAll;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--bg-void)] text-[var(--ink-primary)]">
      {/* Fixed Minimal Top Header (52px desktop / 48px mobile) — never overlaps scrollbar */}
      <header className="z-30 shrink-0 border-b border-white/[0.06] bg-black">
        <div className="mx-auto flex h-12 max-w-[2240px] items-center justify-between px-3 sm:px-4 md:h-[52px] md:px-5 xl:px-6 2xl:px-8">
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

          <button
            type="button"
            onClick={() => setCollectionsOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-[14px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-elevated)] tabular-nums"
          >
            <span>{t.collections}</span>
            {collections.totalSaved > 0 ? (
              <span className="text-[var(--ink-muted)]">({collections.totalSaved})</span>
            ) : null}
          </button>
        </div>
      </header>

      {/* Fixed Single-Level Filter Bar (48px) — stationary chrome above card viewport */}
      <nav
        aria-label="Category filter"
        className="z-20 shrink-0 border-b border-white/[0.04] bg-black"
      >
        <div className="no-scrollbar mx-auto flex h-12 max-w-[2240px] items-center gap-2 overflow-x-auto px-3 sm:px-4 md:px-5 xl:px-6 2xl:px-8">
          {filterTabs.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleCategoryChange(tab.id)}
                className={`relative shrink-0 rounded-[6px] px-3 py-1.5 text-[14px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {tab.label}
                {active ? (
                  <span className="absolute right-3 bottom-0 left-3 h-[2px] bg-[var(--accent-cobalt)]" />
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>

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
        currentFolderId={activeSpecimen ? collections.getFolderId(activeSpecimen.id) : null}
        folders={collections.folders}
        onToggleLike={() => {
          if (activeSpecimen) collections.toggleLike(activeSpecimen.id);
        }}
        onSaveToFolder={(folderId) => {
          if (activeSpecimen) collections.saveToFolder(activeSpecimen.id, folderId);
        }}
        onRemoveSaved={() => {
          if (activeSpecimen) collections.removeSaved(activeSpecimen.id);
        }}
        onRequestClose={handleCloseModal}
      />

      {/* LocalStorage Collections Panel */}
      <CollectionsDialog
        open={collectionsOpen}
        locale={locale}
        specimens={SPECIMENS}
        folders={collections.folders}
        savedMap={collections.savedMap}
        onClose={() => setCollectionsOpen(false)}
        onCreateFolder={collections.createFolder}
        onRemoveSaved={collections.removeSaved}
        onOpenSpecimen={handleOpenFromCollections}
        buildCombinedSkillMarkdown={collections.buildCombinedSkillMarkdown}
      />
    </div>
  );
}
