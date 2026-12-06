"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Heart, X } from "lucide-react";
import { getCachedSpecimenDocs, hasAlignFirstProtocol, loadSpecimenDocs, type Specimen, type SpecimenDocs } from "@/data/specimens";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";
import { SkillDocSection, renderHighlightNote, renderRichInline } from "@/components/DocMarkdown";

export interface ModalRect { left: number; top: number; width: number; height: number; }

interface SpecimenModalProps {
  specimen: Specimen | null;
  sourceRect: ModalRect | null;
  getLiveOriginRect: (specimenId: string) => ModalRect | null;
  locale: Locale;
  isLiked: boolean;
  onToggleLike: () => void;
  onRequestClose: () => void;
}

function computeMetrics(vw: number, vh: number) {
  if (vw < 960) {
    return {
      isStacked: true,
      stageRect: { left: 0, top: 0, width: vw, height: vh },
      sheetWidth: vw,
    };
  }
  const availH = Math.max(460, vh - 84);
  const stageW = Math.round(Math.min(vw * 0.94, 1340));
  const stageH = Math.round(Math.min(availH, 820));
  const stageTop = Math.round(60 + (availH - stageH) / 2);
  const sheetWidth = Math.round(Math.max(368, Math.min(420, stageW * 0.315)));
  return {
    isStacked: false,
    stageRect: { left: Math.round((vw - stageW) / 2), top: stageTop, width: stageW, height: stageH },
    sheetWidth,
  };
}

function flipTransform(origin: ModalRect, stage: ModalRect): string {
  const dx = origin.left + origin.width / 2 - (stage.left + stage.width / 2);
  const dy = origin.top + origin.height / 2 - (stage.top + stage.height / 2);
  const s = Math.max(0.24, Math.min(origin.width / stage.width, origin.height / stage.height));
  return `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
}

export function SpecimenModal({
  specimen,
  sourceRect,
  getLiveOriginRect,
  locale,
  isLiked,
  onToggleLike,
  onRequestClose,
}: SpecimenModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const topHudRef = useRef<HTMLElement | null>(null);
  const sheetScrollRef = useRef<HTMLDivElement | null>(null);
  const stackedScrollRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const copyTimerRef = useRef<number | null>(null);
  const closingRef = useRef(false);

  const [phase, setPhase] = useState<"idle" | "entering" | "open" | "closing">("idle");
  const [transform, setTransform] = useState("none");
  const [fadeOnly, setFadeOnly] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(false);
  const [metrics, setMetrics] = useState(() => computeMetrics(1440, 900));
  const [loadedDocs, setLoadedDocs] = useState<SpecimenDocs | null>(null);
  const [copiedWhich, setCopiedWhich] = useState<"prompt" | "skill" | null>(null);
  const [expanded, setExpanded] = useState({ prompt: false, skill: false });

  const t = MESSAGES[locale];
  const reducedMotion = usePrefersReducedMotion();
  const promptText = loadedDocs?.prompt ?? specimen?.prompt;
  const skillText = loadedDocs?.skillMd ?? specimen?.skillMd;
  const hasAlign = specimen ? hasAlignFirstProtocol(specimen, loadedDocs) : false;

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => () => {
    clearTimers();
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
  }, [clearTimers]);

  useEffect(() => {
    if (!specimen) { setLoadedDocs(null); return; }
    const cached = getCachedSpecimenDocs(specimen.visualId);
    setLoadedDocs(cached);
    if (cached || (!specimen.hasDocs && !specimen.prompt && !specimen.skillMd)) return;
    let cancelled = false;
    loadSpecimenDocs(specimen).then((d) => !cancelled && setLoadedDocs(d)).catch(() => {});
    return () => { cancelled = true; };
  }, [specimen]);

  useEffect(() => {
    if (!specimen) return;
    const onResize = () => setMetrics(computeMetrics(window.innerWidth, window.innerHeight));
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, [specimen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    clearTimers();
    if (!specimen || !dialog) {
      if (dialog?.open) dialog.close();
      setPhase("idle");
      return;
    }
    closingRef.current = false;
    setCopiedWhich(null);
    setExpanded({ prompt: false, skill: false });

    const next = computeMetrics(window.innerWidth, window.innerHeight);
    setMetrics(next);
    if (!dialog.open) { dialog.showModal(); dialog.focus({ preventScroll: true }); }
    if (sheetScrollRef.current) sheetScrollRef.current.scrollTop = 0;
    if (stackedScrollRef.current) stackedScrollRef.current.scrollTop = 0;

    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (rm || !sourceRect) {
      setFadeOnly(true);
      setTransform("none");
      setChromeVisible(false);
      setPhase("entering");
      timersRef.current.push(
        window.setTimeout(() => setChromeVisible(true), 24),
        window.setTimeout(() => setPhase("open"), rm ? 40 : 210)
      );
      return () => clearTimers();
    }

    setFadeOnly(false);
    setTransform(flipTransform(sourceRect, next.stageRect));
    setChromeVisible(false);
    setPhase("entering");
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setTransform("translate3d(0px, 0px, 0) scale(1)"));
    });
    timersRef.current.push(
      window.setTimeout(() => setChromeVisible(true), 150),
      window.setTimeout(() => { setTransform("none"); setPhase("open"); }, 330)
    );
    return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); clearTimers(); };
  }, [specimen, sourceRect, clearTimers]);

  const triggerClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (!specimen || !dialog || closingRef.current) return;
    closingRef.current = true;
    clearTimers();
    setChromeVisible(false);

    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const liveOrigin = getLiveOriginRect(specimen.id);
    if (rm || fadeOnly || !liveOrigin) {
      setPhase("closing");
      timersRef.current.push(
        window.setTimeout(() => { if (dialog.open) dialog.close(); setPhase("idle"); onRequestClose(); }, rm ? 40 : 180)
      );
      return;
    }

    setPhase("closing");
    const raf = requestAnimationFrame(() => setTransform(flipTransform(liveOrigin, metrics.stageRect)));
    timersRef.current.push(
      window.setTimeout(() => { cancelAnimationFrame(raf); if (dialog.open) dialog.close(); setPhase("idle"); onRequestClose(); }, 270)
    );
  }, [specimen, fadeOnly, getLiveOriginRect, metrics.stageRect, clearTimers, onRequestClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCancel = (e: Event) => { e.preventDefault(); triggerClose(); };
    dialog.addEventListener("cancel", onCancel);
    if ("closedBy" in HTMLDialogElement.prototype) return () => dialog.removeEventListener("cancel", onCancel);

    let downOut = false;
    const isOut = (target: EventTarget | null) => {
      const n = target as Node | null;
      return !shellRef.current?.contains(n) && !topHudRef.current?.contains(n);
    };
    const onDown = (e: PointerEvent) => { downOut = isOut(e.target); };
    const onUp = (e: PointerEvent) => { if (downOut && isOut(e.target)) triggerClose(); downOut = false; };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, [triggerClose]);

  const handleCopy = useCallback(async (which: "prompt" | "skill", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = Object.assign(document.createElement("textarea"), { value: text });
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedWhich(which);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedWhich(null), 1800);
  }, []);

  if (!specimen) {
    return <dialog ref={dialogRef} className="look-dialog look-dialog-stage" {...({ closedby: "any" } as Record<string, string>)} />;
  }

  const title = locale === "zh-CN" ? specimen.titleZh : specimen.titleEn;
  const subtitle = locale === "zh-CN" ? specimen.subtitleZh : specimen.subtitleEn;
  const intro = locale === "zh-CN" ? specimen.introZh : specimen.introEn;
  const notes = locale === "zh-CN" ? specimen.designNotesZh : specimen.designNotesEn;
  const headingId = `specimen-modal-title-${specimen.id}`;
  const isPhone = specimen.deviceFrame === "iphone";

  const headerBody = (
    <>
      <div className="flex min-w-0 items-baseline gap-2.5">
        <h1
          id={headingId}
          className={`min-w-0 font-medium tracking-[-0.015em] text-[var(--ink-primary)] ${
            metrics.isStacked ? "truncate text-[0.9375rem] leading-[1.3]" : "truncate text-[0.9375rem] leading-[1.3]"
          }`}
        >
          {title}
        </h1>
        {!metrics.isStacked && subtitle ? (
          <span className="hidden truncate text-[0.8125rem] font-normal text-[var(--ink-muted)] lg:inline">
            {subtitle}
          </span>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onToggleLike}
          aria-label={t.likeSpecimen(title)}
          aria-pressed={isLiked}
          className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-[color,background-color,transform] duration-150 ease-out hover:bg-white/[0.06] enabled:active:scale-[0.96] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 ${
            isLiked ? "text-[var(--state-liked)]" : "text-[var(--ink-muted)] hover:text-[var(--state-liked)]"
          }`}
        >
          <Heart className="h-[15.5px] w-[15.5px]" strokeWidth={1.7} fill={isLiked ? "currentColor" : "none"} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={triggerClose}
          aria-label={t.close}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink-primary)] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
        >
          <X className="h-[16px] w-[16px]" strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>
    </>
  );

  const specimenSheetContent = (
    <div className="flex flex-col gap-6">
      {intro || notes?.length ? (
        <section>
          {intro ? (
            <p data-testid="skill-intro" className="text-[0.875rem] leading-[1.68] text-[var(--ink-primary)]">
              {renderRichInline(intro, false)}
            </p>
          ) : null}
          {notes?.length ? (
            <ul data-testid="skill-highlights" className="mt-4 space-y-2.5">
              {notes.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-[0.8125rem] leading-[1.6] text-[var(--ink-secondary)]">
                  <span aria-hidden="true" className="mt-[8.5px] h-[3.5px] w-[3.5px] shrink-0 rounded-full bg-white/35" />
                  <span className="min-w-0 flex-1">{renderHighlightNote(item)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {promptText || skillText ? (
        <section className="border-t border-white/[0.08] pt-5">
          <h2
            data-testid="skill-export-heading"
            className="mb-3 font-sans text-[0.75rem] font-medium tracking-[0.04em] text-[var(--ink-muted)] uppercase"
          >
            {t.exportForAiLabel}
          </h2>
          <div className="space-y-3">
            {promptText ? (
              <SkillDocSection
                kind="prompt"
                content={promptText}
                alignProtocol={hasAlign}
                copied={copiedWhich === "prompt"}
                expanded={expanded.prompt}
                labels={{
                  badge: t.promptAlignBadge,
                  summary: t.promptAlignSummary,
                  steps: t.promptAlignSteps,
                  copy: t.copyPrompt,
                  copied: t.copiedPrompt,
                  expand: t.expandDoc,
                  collapse: t.collapseDoc,
                }}
                onCopy={() => handleCopy("prompt", promptText)}
                onToggleExpand={() => setExpanded((p) => ({ ...p, prompt: !p.prompt }))}
              />
            ) : null}
            {skillText ? (
              <SkillDocSection
                kind="skill"
                content={skillText}
                copied={copiedWhich === "skill"}
                expanded={expanded.skill}
                labels={{
                  summary: t.skillMdSummary,
                  copy: t.copySkill,
                  copied: t.copiedSkill,
                  expand: t.expandDoc,
                  collapse: t.collapseDoc,
                }}
                onCopy={() => handleCopy("skill", skillText)}
                onToggleExpand={() => setExpanded((p) => ({ ...p, skill: !p.skill }))}
              />
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-labelledby={headingId}
      className="look-dialog look-dialog-stage focus:outline-none"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {copiedWhich === "prompt" ? t.copiedPrompt : copiedWhich === "skill" ? t.copiedSkill : ""}
      </span>

      {!metrics.isStacked ? (
        <header
          ref={topHudRef}
          data-testid="floating-top-hud"
          className="fixed top-4 left-1/2 z-[60] flex -translate-x-1/2 items-center justify-between gap-4 transition-opacity duration-200"
          style={{
            width: `${metrics.stageRect.width}px`,
            opacity: chromeVisible ? 1 : 0,
            pointerEvents: chromeVisible ? "auto" : "none",
          }}
        >
          {headerBody}
        </header>
      ) : null}

      <div
        ref={shellRef}
        data-testid="specimen-stage-shell"
        className={`fixed z-50 flex flex-col overflow-hidden ${metrics.isStacked ? "rounded-none" : "rounded-[18px]"}`}
        style={{
          left: `${metrics.stageRect.left}px`,
          top: `${metrics.stageRect.top}px`,
          width: `${metrics.stageRect.width}px`,
          height: `${metrics.stageRect.height}px`,
          transformOrigin: "center center",
          transform: fadeOnly ? (!reducedMotion && (!chromeVisible || phase === "closing") ? "scale(0.98)" : "scale(1)") : transform,
          transition:
            phase === "entering"
              ? "transform 330ms cubic-bezier(0.22,1,0.36,1), opacity 210ms ease"
              : phase === "closing"
                ? "transform 220ms cubic-bezier(0.32,0,0.2,1), opacity 170ms ease"
                : "none",
          willChange: phase === "entering" || phase === "closing" ? "transform, opacity" : "auto",
          backgroundColor: "var(--bg-void)",
          border: metrics.isStacked ? "0px solid transparent" : `1px solid ${chromeVisible ? "var(--hairline-modal)" : "var(--hairline-hover)"}`,
          boxShadow: !metrics.isStacked && chromeVisible ? "0 32px 96px rgba(0, 0, 0, 0.72)" : "none",
          opacity: phase === "closing" || (fadeOnly && !chromeVisible) ? 0 : 1,
        }}
      >
        {metrics.isStacked ? (
          <>
            <header
              className="relative z-20 flex min-h-[52px] shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[var(--bg-void)] px-4 py-2 transition-opacity duration-200"
              style={{ opacity: chromeVisible ? 1 : 0, pointerEvents: chromeVisible ? "auto" : "none" }}
            >
              {headerBody}
            </header>

            <div className="relative min-h-0 flex-1 overflow-hidden">
              <div
                ref={stackedScrollRef}
                className="overlay-scroll-native h-full overflow-y-auto overscroll-contain"
              >
                <div
                  data-testid="front-media-stage"
                  className={`relative w-full overflow-hidden ${isPhone ? "h-[580px]" : "h-[460px]"}`}
                  style={{ background: specimen.stageBackdrop ?? "var(--bg-void)" }}
                >
                  <SpecimenPreview
                    specimen={specimen}
                    locale={locale}
                    playing={phase === "open" && !reducedMotion}
                    interactive
                    large
                  />
                </div>
                <aside
                  data-testid="specimen-sheet"
                  className="bg-[var(--bg-void)] px-5 py-6 text-[var(--ink-primary)]"
                >
                  {specimenSheetContent}
                </aside>
              </div>
              <OverlayScrollbar scrollRef={stackedScrollRef} insetY={8} />
            </div>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-row overflow-hidden">
            {/* Left Live Interactive Operating Stage */}
            <div
              data-testid="front-media-stage"
              className="relative h-full min-w-0 flex-1 overflow-hidden bg-[var(--bg-void)]"
              style={{ background: specimen.stageBackdrop ?? "var(--bg-void)" }}
            >
              <SpecimenPreview
                specimen={specimen}
                locale={locale}
                playing={phase === "open" && !reducedMotion}
                interactive
                large
              />
            </div>

            {/* Right Architectural Specimen Sheet (Always Visible, Zero Mode Switching) */}
            <aside
              data-testid="specimen-sheet"
              className="relative flex h-full shrink-0 flex-col overflow-hidden border-l border-white/[0.08] bg-[var(--bg-void)] text-[var(--ink-primary)] transition-opacity duration-200"
              style={{
                width: `${metrics.sheetWidth}px`,
                opacity: chromeVisible ? 1 : 0,
                pointerEvents: chromeVisible ? "auto" : "none",
              }}
            >
              <div className="relative min-h-0 flex-1 overflow-hidden">
                <div
                  ref={sheetScrollRef}
                  tabIndex={0}
                  role="region"
                  aria-label={title}
                  className="overlay-scroll-native h-full overflow-y-auto overscroll-contain scroll-pt-4 px-6 py-6 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-cobalt)]"
                >
                  {specimenSheetContent}
                </div>
                <OverlayScrollbar scrollRef={sheetScrollRef} insetY={10} />
              </div>
            </aside>
          </div>
        )}
      </div>
    </dialog>
  );
}
