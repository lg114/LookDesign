"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  ChevronsLeft,
  ChevronsRight,
  Layers,
  LayoutGrid,
  LayoutPanelLeft,
  Menu,
  Orbit,
  Type,
  X,
  type LucideIcon,
} from "lucide-react";
import { SPECIMENS, type Specimen } from "@/data/specimens";
import { useLikes } from "@/hooks/useLikes";
import { useSpotlightPlayer } from "@/hooks/useSpotlightPlayer";
import { MESSAGES, type FilterCategory, type Locale } from "@/lib/i18n";
import { SpecimenBench } from "@/components/SpecimenBench";
import { SpecimenModal, type ModalRect } from "@/components/SpecimenModal";
import { LookDesignLogo } from "@/components/LookDesignLogo";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";

const LOCALE: Locale = "en-US";

type FilterMsgKey = "filterAll" | "filterComponent" | "filterLayout" | "filterAnimation" | "filterTypography";

const FILTER_ITEMS: { id: FilterCategory; msgKey: FilterMsgKey; icon: LucideIcon }[] = [
  { id: "all", msgKey: "filterAll", icon: LayoutGrid },
  { id: "component", msgKey: "filterComponent", icon: Layers },
  { id: "layout", msgKey: "filterLayout", icon: LayoutPanelLeft },
  { id: "animation", msgKey: "filterAnimation", icon: Orbit },
  { id: "typography", msgKey: "filterTypography", icon: Type },
];

function runSmoothTransition(update: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && typeof doc.startViewTransition === "function") {
    doc.startViewTransition(() => flushSync(update));
    return;
  }
  update();
}

export function LookDesignApp({ initialSpecimenSlug = null }: { initialSpecimenSlug?: string | null }) {
  const [category, setCategory] = useState<FilterCategory>("all");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [blinkTrigger, setBlinkTrigger] = useState(0);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [activeSpecimen, setActiveSpecimen] = useState<Specimen | null>(() =>
    initialSpecimenSlug ? SPECIMENS.find((s) => s.slug === initialSpecimenSlug || s.id === initialSpecimenSlug) ?? null : null
  );
  const [modalSourceRect, setModalSourceRect] = useState<ModalRect | null>(null);

  const invokerRef = useRef<HTMLElement | null>(null);
  const pushedHistoryRef = useRef(false);
  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const mobileDrawerRef = useRef<HTMLDialogElement | null>(null);
  const mobileDrawerSheetRef = useRef<HTMLElement | null>(null);
  const drawerOpenBtnRef = useRef<HTMLButtonElement | null>(null);
  const sidebarNavId = useId();
  const drawerId = useId();
  const likes = useLikes();

  const t = MESSAGES[LOCALE];

  useEffect(() => {
    document.documentElement.lang = "en";
    document.documentElement.dataset.ready = "1";
  }, []);

  useEffect(() => {
    document.title = activeSpecimen ? `${activeSpecimen.titleEn} · LookDesign` : "LookDesign";
  }, [activeSpecimen]);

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

  const openMobileDrawer = useCallback(() => {
    const dlg = mobileDrawerRef.current;
    if (!dlg || dlg.open) return;
    dlg.showModal();
    setMobileDrawerOpen(true);
  }, []);

  const closeMobileDrawer = useCallback(() => {
    const dlg = mobileDrawerRef.current;
    if (dlg?.open) dlg.close();
    setMobileDrawerOpen(false);
    drawerOpenBtnRef.current?.focus();
  }, []);

  const filteredSpecimens = useMemo(
    () => (category === "all" ? SPECIMENS : SPECIMENS.filter((s) => s.categories.includes(category))),
    [category]
  );
  const videoSpecimenIds = useMemo(
    () => filteredSpecimens.filter((s) => s.hasVideo).map((s) => s.id),
    [filteredSpecimens]
  );

  const spotlight = useSpotlightPlayer({
    suspended: Boolean(activeSpecimen) || mobileDrawerOpen,
    videoSpecimenIds,
    scrollContainerRef: feedScrollRef,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey || activeSpecimen || mobileDrawerOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      if (window.innerWidth < 768) return;
      e.preventDefault();
      setSidebarCollapsed((prev) => !prev);
      setBlinkTrigger((n) => n + 1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSpecimen, mobileDrawerOpen]);

  const handleCategoryChange = useCallback(
    (next: FilterCategory) => {
      setBlinkTrigger((n) => n + 1);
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
    [category]
  );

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

  const getLiveOriginRect = useCallback(
    (id: string): ModalRect | null => {
      const card = spotlight.getCardElement(id);
      if (!card) return null;
      const r = (card.querySelector<HTMLElement>("[data-specimen-media]") ?? card).getBoundingClientRect();
      return r.bottom < 0 || r.top > window.innerHeight || r.width === 0
        ? null
        : { left: r.left, top: r.top, width: r.width, height: r.height };
    },
    [spotlight]
  );

  const activeTabKey = FILTER_ITEMS.find((item) => item.id === category)?.msgKey ?? "filterAll";

  const renderCategoryItems = (compact: boolean, onAfterSelect?: () => void) => (
    <ul className={`sidebar-cat-list flex flex-col ${compact ? "items-center gap-1.5" : "gap-1"}`}>
      {FILTER_ITEMS.map(({ id, msgKey, icon: Icon }) => {
        const active = category === id;
        const label = t[msgKey];
        return (
          <li
            key={id}
            data-active={active ? "true" : "false"}
            className={`sidebar-cat-item relative ${compact ? "flex w-full justify-center" : "w-full"}`}
          >
            <button
              type="button"
              aria-pressed={active}
              aria-label={compact ? label : undefined}
              onClick={() => {
                handleCategoryChange(id);
                onAfterSelect?.();
              }}
              className={`group/item relative cursor-pointer rounded-[8px] font-medium transition-[color,transform] duration-150 ease-out enabled:active:scale-[0.97] ${
                compact
                  ? "flex h-9 w-9 items-center justify-center"
                  : "flex h-9 w-full items-center gap-2.5 pl-3.5 pr-2.5 text-[13.5px] [@media(hover:hover)_and_(prefers-reduced-motion:no-preference)]:hover:translate-x-[2px]"
              } ${
                active
                  ? "text-[var(--ink-primary)]"
                  : "text-[var(--ink-secondary)] [@media(hover:hover)]:hover:text-[var(--ink-primary)]"
              }`}
            >
              <Icon
                className={`h-[15px] w-[15px] shrink-0 transition-colors duration-150 ${
                  active
                    ? "text-[var(--accent-cobalt)]"
                    : "text-[var(--ink-secondary)] [@media(hover:hover)]:group-hover/item:text-[var(--ink-primary)]"
                }`}
                strokeWidth={1.7}
                aria-hidden="true"
              />
              {!compact ? <span className="truncate">{label}</span> : null}
              {compact ? (
                <span
                  aria-hidden="true"
                  className="sidebar-float-tip pointer-events-none absolute left-full z-50 ml-3 hidden translate-x-[-4px] items-center rounded-[6px] border border-white/[0.12] bg-[var(--bg-elevated)] px-2.5 py-1 text-[12px] font-medium whitespace-nowrap text-[var(--ink-primary)] opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.55)] transition-[opacity,transform] duration-150 ease-out [@media(hover:hover)]:inline-flex [@media(hover:hover)]:group-hover/item:translate-x-0 [@media(hover:hover)]:group-hover/item:opacity-100 [@media(hover:hover)]:group-focus-visible/item:translate-x-0 [@media(hover:hover)]:group-focus-visible/item:opacity-100"
                >
                  {label}
                </span>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-[var(--bg-void)] text-[var(--ink-primary)] md:flex-row">
      <a
        href="#specimen-bench-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-[80] focus:rounded-[6px] focus:bg-[var(--bg-elevated)] focus:px-3 focus:py-1.5 focus:text-[13px] focus:font-medium focus:text-[var(--ink-primary)]"
      >
        {t.skipToContent}
      </a>

      {/* Desktop Collapsible Sidebar (borderless darkroom rail) */}
      <aside
        aria-label="Sidebar"
        className={`relative z-20 hidden shrink-0 flex-col bg-[var(--bg-void)] transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none md:flex ${
          sidebarCollapsed ? "w-[68px]" : "w-[216px]"
        }`}
      >
        <div
          className={`flex h-16 shrink-0 items-center ${
            sidebarCollapsed ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          {sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => {
                setSidebarCollapsed(false);
                setBlinkTrigger((n) => n + 1);
              }}
              aria-label="Expand sidebar"
              aria-expanded={false}
              aria-controls={sidebarNavId}
              className="collapsed-logo-btn relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] transition-[background-color,transform] duration-150 ease-out enabled:active:scale-[0.95]"
            >
              <span className="collapsed-logo-eyes inline-flex items-center justify-center">
                <LookDesignLogo interactive size="md" collapsed blinkTrigger={blinkTrigger} />
              </span>
              <ChevronsRight
                className="collapsed-logo-arrows pointer-events-none absolute h-[16px] w-[16px] text-[var(--ink-primary)]"
                strokeWidth={2}
                aria-hidden="true"
              />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleCategoryChange("all")}
              aria-label="LookDesign"
              className="inline-flex cursor-pointer items-center rounded-[8px] py-1 transition-colors duration-150"
            >
              <LookDesignLogo interactive size="md" blinkTrigger={blinkTrigger} />
            </button>
          )}

          {!sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => {
                setSidebarCollapsed(true);
                setBlinkTrigger((n) => n + 1);
              }}
              aria-label="Collapse sidebar"
              aria-expanded={true}
              aria-controls={sidebarNavId}
              title="Collapse sidebar ([)"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-[var(--ink-secondary)] transition-[background-color,color,transform] duration-150 [@media(hover:hover)]:hover:bg-white/[0.10] [@media(hover:hover)]:hover:text-[var(--ink-primary)] enabled:active:scale-[0.96]"
            >
              <ChevronsLeft className="h-[16px] w-[16px]" strokeWidth={1.9} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <nav
          id={sidebarNavId}
          aria-label={t.categoryFilterLabel}
          className={`flex-1 pt-1 ${sidebarCollapsed ? "overflow-visible px-2" : "overflow-y-auto px-3"}`}
        >
          {renderCategoryItems(sidebarCollapsed)}
        </nav>
      </aside>

      {/* Mobile Compact Bar (< 768px) */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[var(--bg-void)] px-4 md:hidden">
        <button
          type="button"
          onClick={() => handleCategoryChange("all")}
          aria-label="LookDesign"
          className="inline-flex items-center rounded-[4px] py-1"
        >
          <LookDesignLogo interactive size="md" />
        </button>

        <button
          ref={drawerOpenBtnRef}
          type="button"
          onClick={openMobileDrawer}
          aria-label={`${t[activeTabKey]}, open navigation menu`}
          aria-expanded={mobileDrawerOpen}
          aria-controls={drawerId}
          className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[8px] px-2.5 text-[13.5px] font-medium text-[var(--ink-secondary)] transition-[background-color,color,transform] duration-150 [@media(hover:hover)]:hover:bg-white/[0.06] [@media(hover:hover)]:hover:text-[var(--ink-primary)] enabled:active:scale-[0.97]"
        >
          <Menu className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{t[activeTabKey]}</span>
        </button>
      </div>

      {/* Mobile Navigation Drawer (<dialog>) */}
      <dialog
        ref={mobileDrawerRef}
        id={drawerId}
        aria-label="Navigation drawer"
        onClose={() => {
          setMobileDrawerOpen(false);
          drawerOpenBtnRef.current?.focus();
        }}
        onClick={(e) => {
          if (mobileDrawerSheetRef.current && !mobileDrawerSheetRef.current.contains(e.target as Node)) {
            closeMobileDrawer();
          }
        }}
        className="mobile-nav-drawer"
      >
        <nav
          ref={mobileDrawerSheetRef}
          aria-label={t.categoryFilterLabel}
          className="flex h-dvh w-[min(260px,80dvw)] flex-col border-r border-white/[0.08] bg-[var(--bg-void)] p-4"
        >
          <div className="flex h-10 items-center justify-between">
            <button
              type="button"
              onClick={() => {
                handleCategoryChange("all");
                closeMobileDrawer();
              }}
              aria-label="LookDesign"
              className="inline-flex items-center rounded-[4px] py-1"
            >
              <LookDesignLogo interactive size="md" />
            </button>

            <button
              type="button"
              autoFocus
              onClick={closeMobileDrawer}
              aria-label="Close menu"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--ink-muted)] transition-colors [@media(hover:hover)]:hover:bg-white/[0.06] [@media(hover:hover)]:hover:text-[var(--ink-primary)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-5 flex-1 overflow-y-auto overscroll-contain">
            {renderCategoryItems(false, closeMobileDrawer)}
          </div>
        </nav>
      </dialog>

      {/* Main Content Bench */}
      <div className="relative z-10 min-h-0 min-w-0 flex-1 overflow-hidden">
        <div
          ref={feedScrollRef}
          tabIndex={0}
          role="region"
          aria-label={t.benchLabel}
          className="overlay-scroll-native h-full overflow-y-auto overscroll-contain scroll-pt-8 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-cobalt)]"
        >
          <main
            id="specimen-bench-main"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1680px] px-4 pt-6 pb-20 focus:outline-none sm:px-6 md:px-8 md:pt-8 md:pb-24"
          >
            <h1 className="sr-only">{t.pageHeading}</h1>
            <p role="status" aria-live="polite" className="sr-only">
              {t.specimenCount(filteredSpecimens.length)}
            </p>

            {filteredSpecimens.length === 0 ? (
              <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
                <p className="text-[14px] text-[var(--ink-muted)]">
                  {SPECIMENS.length === 0 ? t.emptyArchiveTitle : t.emptyCategoryTitle(t[activeTabKey])}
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
                locale={LOCALE}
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
          </main>
        </div>
        <OverlayScrollbar scrollRef={feedScrollRef} insetY={8} />
      </div>

      <SpecimenModal
        specimen={activeSpecimen}
        sourceRect={modalSourceRect}
        getLiveOriginRect={getLiveOriginRect}
        locale={LOCALE}
        isLiked={activeSpecimen ? likes.isLiked(activeSpecimen.id) : false}
        onToggleLike={() => activeSpecimen && likes.toggleLike(activeSpecimen.id)}
        onRequestClose={handleCloseModal}
      />
    </div>
  );
}
