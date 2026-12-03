"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowDown } from "lucide-react";
import { SPECIMENS, type Specimen } from "@/data/specimens";
import { useLikes } from "@/hooks/useLikes";
import { useSpotlightPlayer } from "@/hooks/useSpotlightPlayer";
import { MESSAGES, type FilterCategory, type Locale } from "@/lib/i18n";
import { SpecimenBench } from "@/components/SpecimenBench";
import { SpecimenModal, type ModalRect } from "@/components/SpecimenModal";
import { LookDesignLogo } from "@/components/LookDesignLogo";
import { OpticalLightField } from "@/components/OpticalLightField";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";
import { MorphLabel } from "@/components/MorphLabel";

const LOCALE_KEY = "lookdesign_locale_v1";
const FILTER_KEYS: [FilterCategory, "filterAll" | "filterComponent" | "filterTypography" | "filterMotion"][] = [
  ["all", "filterAll"],
  ["component", "filterComponent"],
  ["typography", "filterTypography"],
  ["motion", "filterMotion"],
];

function resolveClientLocale(): Locale {
  try {
    const s = window.localStorage.getItem(LOCALE_KEY);
    if (s === "zh-CN" || s === "en-US") return s;
  } catch {}
  return (navigator.language?.toLowerCase() ?? "zh-cn").startsWith("zh") ? "zh-CN" : "en-US";
}

function runSmoothTransition(update: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && typeof doc.startViewTransition === "function") {
    doc.startViewTransition(() => flushSync(update));
    return;
  }
  update();
}

export function LookDesignApp({ initialSpecimenSlug = null }: { initialSpecimenSlug?: string | null }) {
  const [locale, setLocale] = useState<Locale>("zh-CN");
  const [category, setCategory] = useState<FilterCategory>("all");
  const [activeSpecimen, setActiveSpecimen] = useState<Specimen | null>(() =>
    initialSpecimenSlug ? SPECIMENS.find((s) => s.slug === initialSpecimenSlug || s.id === initialSpecimenSlug) ?? null : null
  );
  const [modalSourceRect, setModalSourceRect] = useState<ModalRect | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);

  const invokerRef = useRef<HTMLElement | null>(null);
  const pushedHistoryRef = useRef(false);
  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const benchSectionRef = useRef<HTMLElement | null>(null);
  const likes = useLikes();

  useEffect(() => {
    const resolved = resolveClientLocale();
    if (resolved !== "zh-CN") setLocale(resolved);
    document.documentElement.lang = resolved;
    document.documentElement.dataset.ready = "1";
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = activeSpecimen ? `${locale === "zh-CN" ? activeSpecimen.titleZh : activeSpecimen.titleEn} · LookDesign` : "LookDesign";
  }, [activeSpecimen, locale]);

  useEffect(() => {
    const el = feedScrollRef.current;
    if (!el) return;
    const onScroll = () => setIsScrolled((p) => (p === (el.scrollTop > 20) ? p : el.scrollTop > 20));
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      pushedHistoryRef.current = false;
      const m = window.location.pathname.match(/^\/s\/([^/]+)$/);
      setModalSourceRect(null);
      setActiveSpecimen(m ? SPECIMENS.find((s) => s.slug === m[1] || s.id === m[1]) ?? null : null);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const filteredSpecimens = useMemo(() => (category === "all" ? SPECIMENS : SPECIMENS.filter((s) => s.categories.includes(category))), [category]);
  const videoSpecimenIds = useMemo(() => filteredSpecimens.filter((s) => s.hasVideo).map((s) => s.id), [filteredSpecimens]);

  const spotlight = useSpotlightPlayer({ suspended: Boolean(activeSpecimen), videoSpecimenIds, scrollContainerRef: feedScrollRef });

  const handleCategoryChange = useCallback((next: FilterCategory) => {
    if (next !== category) runSmoothTransition(() => setCategory(next));
  }, [category]);

  const handleOpenFromBench = useCallback((specimen: Specimen, rect: DOMRect, invoker: HTMLElement | null) => {
    invokerRef.current = invoker;
    setModalSourceRect({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
    setActiveSpecimen(specimen);
    pushedHistoryRef.current = true;
    window.history.pushState({ specimenSlug: specimen.slug }, "", `/s/${specimen.slug}`);
  }, []);

  const handleCloseModal = useCallback(() => {
    setActiveSpecimen(null);
    setModalSourceRect(null);
    if (window.location.pathname.startsWith("/s/")) {
      if (pushedHistoryRef.current) { pushedHistoryRef.current = false; window.history.back(); }
      else window.history.replaceState({}, "", "/");
    }
    invokerRef.current?.focus();
    invokerRef.current = null;
  }, []);

  const getLiveOriginRect = useCallback((id: string): ModalRect | null => {
    const card = spotlight.getCardElement(id);
    if (!card) return null;
    const r = (card.querySelector<HTMLElement>("[data-specimen-media]") ?? card).getBoundingClientRect();
    return r.bottom < 0 || r.top > window.innerHeight || r.width === 0 ? null : { left: r.left, top: r.top, width: r.width, height: r.height };
  }, [spotlight]);

  const t = MESSAGES[locale];
  const activeTabKey = FILTER_KEYS.find(([id]) => id === category)?.[1] ?? "filterAll";

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-[var(--bg-void)] text-[var(--ink-primary)]">
      <a href="#specimen-bench-main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-[80] focus:rounded-[6px] focus:bg-[var(--bg-elevated)] focus:px-3 focus:py-1.5 focus:text-[13px] focus:font-medium focus:text-[var(--ink-primary)]">
        {t.skipToContent}
      </a>

      <div className="relative z-10 min-h-0 flex-1 overflow-hidden">
        <div ref={feedScrollRef} tabIndex={0} role="region" aria-label={t.benchLabel} className="overlay-scroll-native flex h-full flex-col overflow-y-auto overscroll-contain scroll-pt-20 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-cobalt)]">
          <div className="relative flex min-h-full flex-col">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-0 h-dvh">
              <OpticalLightField suspended={Boolean(activeSpecimen)} />
            </div>

            <header className="sticky top-0 z-30 shrink-0">
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-0 top-0 -bottom-6 -z-10 backdrop-blur-md transition-opacity duration-300 ${isScrolled ? "opacity-100" : "opacity-0"}`}
                style={{
                  background: "linear-gradient(to bottom, rgba(7, 7, 6, 0.86) 0%, rgba(7, 7, 6, 0.54) 56%, rgba(7, 7, 6, 0) 100%)",
                  maskImage: "linear-gradient(to bottom, #000 0%, #000 58%, rgba(0, 0, 0, 0) 100%)",
                  WebkitMaskImage: "linear-gradient(to bottom, #000 0%, #000 58%, rgba(0, 0, 0, 0) 100%)",
                }}
              />
              <div className="mx-auto flex h-16 max-w-[1520px] items-center justify-between px-4 sm:px-6 md:px-10 min-[1920px]:max-w-[2240px]">
                <button
                  type="button"
                  onClick={() => {
                    handleCategoryChange("all");
                    feedScrollRef.current?.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
                  }}
                  aria-label="LookDesign"
                  className="inline-flex items-center rounded-[4px] py-1"
                >
                  <LookDesignLogo interactive size="md" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next: Locale = locale === "zh-CN" ? "en-US" : "zh-CN";
                    setLocale(next);
                    try { window.localStorage.setItem(LOCALE_KEY, next); } catch {}
                  }}
                  aria-label={t.toggleLanguageLabel}
                  className="inline-flex h-8 w-9 shrink-0 items-center justify-center rounded-[6px] text-[12.5px] font-medium tracking-[0.02em] text-[var(--ink-secondary)] drop-shadow-[0_1px_8px_rgba(7,7,6,0.55)] transition-[color,background-color,transform] duration-150 ease-out [@media(hover:hover)]:hover:bg-white/[0.08] [@media(hover:hover)]:hover:text-[var(--ink-primary)] enabled:active:scale-[0.96] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
                >
                  <MorphLabel zh="EN" en="中" lang={locale} easeWidth={false} align="center" className="w-full" />
                </button>
              </div>
            </header>

            <section className="relative z-10 mx-auto flex min-h-[calc(100dvh-64px)] w-full max-w-[1520px] flex-col items-center justify-center px-4 pb-16 text-center sm:px-6 md:px-10 md:pb-20 min-[1920px]:max-w-[2240px]">
              <h1 className="hero-enter max-w-[920px] text-[38px] font-semibold tracking-[-0.036em] leading-[1.08] text-[var(--ink-primary)] drop-shadow-[0_2px_24px_rgba(7,7,6,0.55)] text-balance sm:text-[54px] md:text-[66px] lg:text-[74px]">
                <span className="block">{t.heroTitleLine1}</span>
                <span className="mt-1 block text-[#DDE6FF]">{t.heroTitleLine2}</span>
              </h1>
              <p className="hero-enter mt-5 max-w-[580px] text-[15px] leading-[1.68] text-[#D7D4CD] drop-shadow-[0_1px_14px_rgba(7,7,6,0.72)] text-pretty sm:mt-6 sm:text-[17px]" style={{ animationDelay: "70ms" }}>
                {t.heroSubtitle}
              </p>
              <div className="hero-enter mt-9 flex items-center justify-center sm:mt-10" style={{ animationDelay: "140ms" }}>
                <button
                  type="button"
                  onClick={() => {
                    const el = feedScrollRef.current, target = benchSectionRef.current;
                    if (!el || !target) return;
                    el.scrollTo({ top: Math.max(0, target.offsetTop - 64), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.16] bg-white/[0.07] px-5 text-[13.5px] font-medium text-[#F7F6F3]/92 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_1px_2px_rgba(0,0,0,0.28)] backdrop-blur-md transition-[background-color,border-color,box-shadow,color,transform] duration-150 ease-out [@media(hover:hover)]:hover:border-white/[0.34] [@media(hover:hover)]:hover:bg-white/[0.12] [@media(hover:hover)]:hover:text-white [@media(hover:hover)]:hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_1px_2px_rgba(0,0,0,0.32)] enabled:active:scale-[0.97]"
                >
                  <span>{t.heroCta}</span>
                  <ArrowDown className="h-[14px] w-[14px] shrink-0" strokeWidth={1.85} aria-hidden="true" />
                </button>
              </div>
            </section>

            <main ref={benchSectionRef} id="specimen-bench-main" tabIndex={-1} className="relative z-10 mx-auto flex min-h-[calc(100dvh-64px)] w-full max-w-[1520px] flex-1 flex-col scroll-mt-16 px-4 pt-8 pb-24 focus:outline-none sm:px-6 md:px-10 md:pt-10 md:pb-28 min-[1920px]:max-w-[2240px]">
              <div className="flex items-center justify-between gap-4 border-b border-white/[0.08]">
                <nav aria-label={t.categoryFilterLabel} className="no-scrollbar flex items-center overflow-x-auto">
                  <div className="relative flex items-center gap-6 md:gap-7">
                    {FILTER_KEYS.map(([id, msgKey], idx) => {
                      const active = category === id;
                      return (
                        <button key={id} type="button" aria-pressed={active} onClick={() => handleCategoryChange(id)} className={`relative flex min-h-11 shrink-0 items-center pb-1 text-[13.5px] font-medium transition-colors duration-150 ${active ? "text-[var(--ink-primary)]" : "text-[var(--ink-muted)] hover:text-[var(--ink-body)]"}`}>
                          <MorphLabel zh={MESSAGES["zh-CN"][msgKey]} en={MESSAGES["en-US"][msgKey]} lang={locale} delayMs={idx * 22} />
                          <span aria-hidden="true" className={`pointer-events-none absolute bottom-1.5 left-1/2 h-[4px] w-[4px] -translate-x-1/2 rounded-full bg-[var(--accent-cobalt)] transition-[opacity,transform] duration-150 ease-out ${active ? "scale-100 opacity-100" : "scale-50 opacity-0"}`} />
                        </button>
                      );
                    })}
                  </div>
                </nav>
                <span className="hidden shrink-0 pb-1 text-[12.5px] text-[var(--ink-muted)] tabular-nums sm:inline">{t.specimenCount(filteredSpecimens.length)}</span>
              </div>

              <div className="w-full pt-7 md:pt-8">
                {filteredSpecimens.length === 0 ? (
                  <div className="flex min-h-[45vh] flex-col items-center justify-center text-center">
                    <p className="text-[14px] text-[var(--ink-muted)]">{SPECIMENS.length === 0 ? t.emptyArchiveTitle : t.emptyCategoryTitle(t[activeTabKey])}</p>
                    {SPECIMENS.length > 0 && category !== "all" ? (
                      <button type="button" onClick={() => handleCategoryChange("all")} className="mt-4 rounded-[6px] border border-white/15 bg-[var(--bg-elevated)] px-4 py-2 text-[13.5px] font-medium text-[var(--ink-primary)] hover:border-white/30">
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
                    isLiked={likes.isLiked}
                    onToggleLike={likes.toggleLike}
                    registerCard={spotlight.registerCard}
                    onCardEnter={spotlight.onCardEnter}
                    onCardLeave={spotlight.onCardLeave}
                    onOpenSpecimen={handleOpenFromBench}
                  />
                )}
              </div>
            </main>
          </div>
        </div>
        <OverlayScrollbar scrollRef={feedScrollRef} insetY={8} />
      </div>

      <SpecimenModal
        specimen={activeSpecimen}
        sourceRect={modalSourceRect}
        getLiveOriginRect={getLiveOriginRect}
        locale={locale}
        isLiked={activeSpecimen ? likes.isLiked(activeSpecimen.id) : false}
        onToggleLike={() => activeSpecimen && likes.toggleLike(activeSpecimen.id)}
        onRequestClose={handleCloseModal}
      />
    </div>
  );
}
