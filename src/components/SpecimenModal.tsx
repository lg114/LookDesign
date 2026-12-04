"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Heart, RotateCcw, X } from "lucide-react";
import { getCachedSpecimenDocs, hasAlignFirstProtocol, loadSpecimenDocs, type Specimen, type SpecimenControl, type SpecimenDocs } from "@/data/specimens";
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

function computeMetrics(vw: number, vh: number, hasControls: boolean) {
  if (vw < 768) {
    return { isMobile: true, stageRect: { left: 0, top: 0, width: vw, height: vh }, skillPaneW: vw, dockLeft: 0, dockTop: 0, dockWidth: vw };
  }
  const availH = Math.max(360, vh - 64 - (hasControls ? 96 : 32));
  const stageW = Math.round(Math.min(vw * 0.92, 1280));
  const stageH = Math.round(Math.min(availH, 1020));
  const stageTop = Math.round(64 + (availH - stageH) / 2);
  const dockWidth = Math.round(Math.min(stageW, vw * 0.88, 760));
  return {
    isMobile: false,
    stageRect: { left: Math.round((vw - stageW) / 2), top: stageTop, width: stageW, height: stageH },
    skillPaneW: Math.round(Math.max(440, Math.min(680, stageW * 0.55))),
    dockLeft: Math.round((vw - dockWidth) / 2),
    dockTop: Math.min(vh - 72, stageTop + stageH + 14),
    dockWidth,
  };
}

function flipTransform(origin: ModalRect, stage: ModalRect): string {
  const dx = origin.left + origin.width / 2 - (stage.left + stage.width / 2);
  const dy = origin.top + origin.height / 2 - (stage.top + stage.height / 2);
  const s = Math.max(0.24, Math.min(origin.width / stage.width, origin.height / stage.height));
  return `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
}

const defaultParams = (controls?: SpecimenControl[]) =>
  Object.fromEntries((controls ?? []).map((c) => [c.key, c.defaultValue]));

function formatVal(c: SpecimenControl, v: number) {
  const dec = c.step < 1 ? (String(c.step).split(".")[1]?.length ?? 1) : 0;
  return `${dec ? Number(v.toFixed(dec)) : Math.round(v)}${c.unit ?? ""}`;
}

export function SpecimenModal({ specimen, sourceRect, getLiveOriginRect, locale, isLiked, onToggleLike, onRequestClose }: SpecimenModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const topHudRef = useRef<HTMLElement | null>(null);
  const bottomHudRef = useRef<HTMLDivElement | null>(null);
  const skillScrollRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const copyTimerRef = useRef<number | null>(null);
  const closingRef = useRef(false);

  const [phase, setPhase] = useState<"idle" | "entering" | "open" | "closing">("idle");
  const [transform, setTransform] = useState("none");
  const [fadeOnly, setFadeOnly] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(false);
  const [activeView, setActiveView] = useState<"demo" | "skill">("demo");
  const [metrics, setMetrics] = useState(() => computeMetrics(1440, 900, true));
  const [params, setParams] = useState<Record<string, number>>({});
  const [loadedDocs, setLoadedDocs] = useState<SpecimenDocs | null>(null);
  const [copiedWhich, setCopiedWhich] = useState<"prompt" | "skill" | null>(null);
  const [expanded, setExpanded] = useState({ prompt: false, skill: false });

  const t = MESSAGES[locale];
  const reducedMotion = usePrefersReducedMotion();
  const controls = specimen?.controls;
  const hasControls = Boolean(controls?.length);
  const promptText = loadedDocs?.prompt ?? specimen?.prompt;
  const skillText = loadedDocs?.skillMd ?? specimen?.skillMd;
  const hasAlign = specimen ? hasAlignFirstProtocol(specimen, loadedDocs) : false;
  const hasSkill = Boolean(specimen?.hasDocs || skillText || promptText);
  const isSkillView = activeView === "skill";

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => () => { clearTimers(); if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current); }, [clearTimers]);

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
    const onResize = () => setMetrics(computeMetrics(window.innerWidth, window.innerHeight, hasControls));
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, [specimen, hasControls]);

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
    setActiveView("demo");
    setParams(defaultParams(specimen.controls));

    const next = computeMetrics(window.innerWidth, window.innerHeight, Boolean(specimen.controls?.length));
    setMetrics(next);
    if (!dialog.open) { dialog.showModal(); dialog.focus({ preventScroll: true }); }

    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (rm || !sourceRect) {
      setFadeOnly(true);
      setTransform("none");
      setChromeVisible(false);
      setPhase("entering");
      timersRef.current.push(window.setTimeout(() => setChromeVisible(true), 24), window.setTimeout(() => setPhase("open"), rm ? 40 : 210));
      return () => clearTimers();
    }

    setFadeOnly(false);
    setTransform(flipTransform(sourceRect, next.stageRect));
    setChromeVisible(false);
    setPhase("entering");
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => { raf2 = requestAnimationFrame(() => setTransform("translate3d(0px, 0px, 0) scale(1)")); });
    timersRef.current.push(window.setTimeout(() => setChromeVisible(true), 160), window.setTimeout(() => { setTransform("none"); setPhase("open"); }, 340));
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
      timersRef.current.push(window.setTimeout(() => { if (dialog.open) dialog.close(); setPhase("idle"); onRequestClose(); }, rm ? 40 : 180));
      return;
    }

    setActiveView("demo");
    setPhase("closing");
    const raf = requestAnimationFrame(() => setTransform(flipTransform(liveOrigin, metrics.stageRect)));
    timersRef.current.push(window.setTimeout(() => { cancelAnimationFrame(raf); if (dialog.open) dialog.close(); setPhase("idle"); onRequestClose(); }, 270));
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
      return !shellRef.current?.contains(n) && !topHudRef.current?.contains(n) && !bottomHudRef.current?.contains(n);
    };
    const onDown = (e: PointerEvent) => { downOut = isOut(e.target); };
    const onUp = (e: PointerEvent) => { if (downOut && isOut(e.target)) triggerClose(); downOut = false; };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => { dialog.removeEventListener("cancel", onCancel); dialog.removeEventListener("pointerdown", onDown); dialog.removeEventListener("pointerup", onUp); };
  }, [triggerClose]);

  const modified = useMemo(() => Boolean(controls?.some((c) => Math.abs((params[c.key] ?? c.defaultValue) - c.defaultValue) > 0.0001)), [controls, params]);

  const handleCopy = useCallback(async (which: "prompt" | "skill", text: string) => {
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = Object.assign(document.createElement("textarea"), { value: text });
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
    }
    setCopiedWhich(which);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedWhich(null), 1800);
  }, []);

  if (!specimen) {
    return <dialog ref={dialogRef} className="look-dialog look-dialog-stage" {...({ closedby: "any" } as Record<string, string>)} />;
  }

  const title = locale === "zh-CN" ? specimen.titleZh : specimen.titleEn;
  const intro = locale === "zh-CN" ? specimen.introZh : specimen.introEn;
  const notes = locale === "zh-CN" ? specimen.designNotesZh : specimen.designNotesEn;
  const headingId = `specimen-modal-title-${specimen.id}`;

  const headerBody = (
    <>
      <h1 id={headingId} className={`min-w-0 font-medium tracking-[-0.01em] text-[var(--ink-primary)] ${metrics.isMobile ? "text-[0.875rem] leading-[1.28]" : "truncate text-[0.9375rem] leading-[1.3]"}`}>{title}</h1>
      <div className={`flex shrink-0 items-center ${metrics.isMobile ? "gap-1" : "gap-1.5"}`}>
        <button type="button" onClick={onToggleLike} aria-label={t.likeSpecimen(title)} aria-pressed={isLiked} className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-[color,transform] duration-150 ease-out enabled:active:scale-[0.96] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 ${isLiked ? "text-[var(--state-liked)]" : "text-[var(--ink-muted)] hover:text-[var(--state-liked)]"}`}>
          <Heart className="h-[15.5px] w-[15.5px]" strokeWidth={1.7} fill={isLiked ? "currentColor" : "none"} aria-hidden="true" />
        </button>
        {hasSkill ? (
          <div role="group" aria-label={t.viewModeLabel} className="relative ml-0.5 grid grid-cols-2 items-center rounded-full border border-white/[0.11] bg-[var(--bg-surface)]/90 p-0.5 backdrop-blur-md">
            <span aria-hidden="true" className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-white/[0.14] transition-transform duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" style={{ transform: isSkillView ? "translateX(100%)" : "translateX(0%)" }} />
            {(["demo", "skill"] as const).map((v) => {
              const sel = activeView === v;
              return (
                <button key={v} type="button" onClick={() => { if (!closingRef.current && !sel) { setActiveView(v); if (v === "skill" && skillScrollRef.current) skillScrollRef.current.scrollTop = 0; } }} aria-pressed={sel} className={`relative z-10 rounded-full py-1 text-center text-[0.75rem] font-medium transition-colors duration-150 ${metrics.isMobile ? "w-[46px]" : "w-[56px]"} ${sel ? "text-[var(--ink-primary)]" : "text-[var(--ink-muted)] hover:text-[var(--ink-body)]"}`}>
                  {v === "demo" ? t.viewDemo : t.viewSkill}
                </button>
              );
            })}
          </div>
        ) : null}
        <button type="button" onClick={triggerClose} aria-label={t.close} className="ml-0.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink-primary)] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11">
          <X className="h-[16px] w-[16px]" strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>
    </>
  );

  const controlsBody = hasControls && controls ? (
    <div className={metrics.isMobile ? "flex flex-wrap items-center gap-x-4 gap-y-2.5" : "flex items-center gap-6"}>
      {controls.map((c) => {
        const v = params[c.key] ?? c.defaultValue;
        const pct = Math.max(0, Math.min(100, ((v - c.min) / (c.max - c.min)) * 100));
        const id = `ctrl-${specimen.id}-${c.key}`;
        return (
          <div key={c.key} className={`flex min-w-0 flex-col justify-center gap-1.5 ${metrics.isMobile ? "w-[calc(50%-10px)]" : "flex-1"}`}>
            <div className="flex items-center justify-between gap-2 text-[0.75rem] leading-[1.25]">
              <label htmlFor={id} className="truncate font-medium text-[var(--ink-secondary)]">{locale === "zh-CN" ? c.labelZh : c.labelEn}</label>
              <span className="shrink-0 text-[0.75rem] font-medium tabular-nums text-[var(--ink-primary)]">{formatVal(c, v)}</span>
            </div>
            <div className="relative flex h-4 items-center">
              <input id={id} type="range" min={c.min} max={c.max} step={c.step} value={v} onChange={(e) => setParams((p) => ({ ...p, [c.key]: Number(e.target.value) }))} className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0" />
              <div className="h-[2.5px] w-full overflow-hidden rounded-full bg-white/[0.22]"><div className="h-full rounded-full bg-[var(--ink-primary)]" style={{ width: `${pct}%` }} /></div>
              <span aria-hidden="true" className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/40 bg-[var(--ink-primary)] shadow-xs transition-shadow peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent-cobalt)] peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-[var(--bg-surface)]" style={{ left: `${pct}%` }} />
            </div>
          </div>
        );
      })}
      <button type="button" onClick={() => setParams(defaultParams(controls))} disabled={!modified} aria-label={t.resetParams} className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-[6px] px-2 text-[0.75rem] font-medium transition-opacity ${modified ? "text-[var(--ink-secondary)] opacity-100 hover:bg-white/[0.08] hover:text-[var(--ink-primary)]" : "pointer-events-none text-[var(--ink-muted)] opacity-45"}`}>
        <RotateCcw className="h-3 w-3" strokeWidth={1.7} aria-hidden="true" />
        <span>{t.resetParams}</span>
      </button>
    </div>
  ) : null;

  return (
    <dialog ref={dialogRef} tabIndex={-1} aria-labelledby={headingId} className="look-dialog look-dialog-stage focus:outline-none" {...({ closedby: "any" } as Record<string, string>)}>
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{copiedWhich === "prompt" ? t.copiedPrompt : copiedWhich === "skill" ? t.copiedSkill : ""}</span>

      {!metrics.isMobile ? (
        <header ref={topHudRef} data-testid="floating-top-hud" className="fixed top-4 left-1/2 z-[60] flex -translate-x-1/2 items-center justify-between gap-4 transition-opacity duration-200" style={{ width: `${metrics.stageRect.width}px`, opacity: chromeVisible ? 1 : 0, pointerEvents: chromeVisible ? "auto" : "none" }}>
          {headerBody}
        </header>
      ) : null}

      <div
        ref={shellRef}
        data-testid="specimen-stage-shell"
        className={`fixed z-50 flex flex-col overflow-hidden ${metrics.isMobile ? "rounded-none" : "rounded-[16px]"}`}
        style={{
          left: `${metrics.stageRect.left}px`, top: `${metrics.stageRect.top}px`, width: `${metrics.stageRect.width}px`, height: `${metrics.stageRect.height}px`,
          transformOrigin: "center center",
          transform: fadeOnly ? (!reducedMotion && (!chromeVisible || phase === "closing") ? "scale(0.98)" : "scale(1)") : transform,
          transition: phase === "entering" ? "transform 330ms cubic-bezier(0.22,1,0.36,1), opacity 210ms ease" : phase === "closing" ? "transform 220ms cubic-bezier(0.32,0,0.2,1), opacity 170ms ease" : "none",
          willChange: phase === "entering" || phase === "closing" ? "transform, opacity" : "auto",
          backgroundColor: "var(--bg-void)",
          border: metrics.isMobile ? "0px solid transparent" : `1px solid ${chromeVisible ? "var(--hairline-modal)" : "var(--hairline-hover)"}`,
          boxShadow: !metrics.isMobile && chromeVisible ? "0 32px 96px rgba(0, 0, 0, 0.68)" : "none",
          opacity: phase === "closing" || (fadeOnly && !chromeVisible) ? 0 : 1,
        }}
      >
        {metrics.isMobile ? (
          <header className="relative z-20 flex min-h-[52px] shrink-0 items-center justify-between gap-2 bg-[var(--bg-void)] px-4 py-2 transition-opacity duration-200" style={{ opacity: chromeVisible ? 1 : 0, pointerEvents: chromeVisible ? "auto" : "none" }}>
            {headerBody}
          </header>
        ) : null}

        <div className={`flex min-h-0 flex-1 overflow-hidden ${metrics.isMobile ? "flex-col" : "flex-row"}`}>
          <div
            data-testid="front-media-stage"
            className={`relative overflow-hidden bg-[var(--bg-void)] ${metrics.isMobile ? "w-full transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" : "h-full min-w-0 flex-1"}`}
            style={{
              ...(metrics.isMobile ? (isSkillView ? { height: "clamp(190px, 28vh, 240px)", flex: "0 0 auto" } : { flex: "1 1 0%" }) : undefined),
              background: specimen.stageBackdrop ?? "var(--bg-void)",
            }}
          >
            <SpecimenPreview specimen={specimen} locale={locale} playing={phase === "open" && !reducedMotion} interactive={!isSkillView} params={params} large={!metrics.isMobile || !isSkillView} />
          </div>

          {metrics.isMobile && controlsBody && !isSkillView ? (
            <div data-testid="mobile-controls-bar" className="shrink-0 bg-[var(--bg-void)] px-4 py-3.5 transition-opacity duration-200" style={{ opacity: chromeVisible ? 1 : 0, pointerEvents: chromeVisible ? "auto" : "none" }}>
              {controlsBody}
            </div>
          ) : null}

          {hasSkill ? (
            <aside aria-hidden={!isSkillView} inert={!isSkillView} data-testid="back-skill-face" className={`relative shrink-0 overflow-hidden bg-[var(--bg-void)] text-[var(--ink-primary)] ${metrics.isMobile ? "flex flex-col transition-[flex-grow,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" : "h-full transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"}`} style={metrics.isMobile ? (isSkillView ? { flex: "1 1 0%", opacity: 1 } : { height: "0px", flex: "0 0 0px", opacity: 0, pointerEvents: "none" }) : { width: isSkillView ? `${metrics.skillPaneW}px` : "0px" }}>
              <div className="flex h-full flex-col transition-opacity duration-200" style={{ width: metrics.isMobile ? "100%" : `${metrics.skillPaneW}px`, opacity: isSkillView ? 1 : 0, pointerEvents: isSkillView ? "auto" : "none" }}>
                <div className="flex shrink-0 items-center px-6 pt-5 pb-3 md:px-7 md:pt-6">
                  <h2 className="min-w-0 flex-1 text-[1.0625rem] leading-[1.35] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">{title}</h2>
                </div>
                <div className="relative min-h-0 flex-1 overflow-hidden">
                  <div ref={skillScrollRef} tabIndex={0} role="region" aria-label={title} className="overlay-scroll-native h-full overflow-y-auto overscroll-contain scroll-pt-4 px-6 pt-1 pb-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-cobalt)] md:px-7">
                    {intro || notes?.length ? (
                      <section className="mb-7">
                        {intro ? <p data-testid="skill-intro" className="text-[0.9375rem] leading-[1.68] text-[var(--ink-primary)]">{renderRichInline(intro, false)}</p> : null}
                        {notes?.length ? (
                          <ul data-testid="skill-highlights" className="mt-3.5 space-y-2">
                            {notes.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-2.5 text-[0.8125rem] leading-[1.6] text-[var(--ink-body)]">
                                <span aria-hidden="true" className="mt-[8.5px] h-[3.5px] w-[3.5px] shrink-0 rounded-full bg-white/35" />
                                <span className="min-w-0 flex-1">{renderHighlightNote(item)}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </section>
                    ) : null}
                    <h3 data-testid="skill-export-heading" className="mb-3 font-sans text-[0.84375rem] font-medium tracking-[-0.01em] text-[var(--ink-primary)]">{t.exportForAiLabel}</h3>
                    <div className="space-y-4">
                      {promptText ? (
                        <SkillDocSection kind="prompt" content={promptText} alignProtocol={hasAlign} copied={copiedWhich === "prompt"} expanded={expanded.prompt} labels={{ badge: t.promptAlignBadge, summary: t.promptAlignSummary, steps: t.promptAlignSteps, copy: t.copyPrompt, copied: t.copiedPrompt, expand: t.expandDoc, collapse: t.collapseDoc }} onCopy={() => handleCopy("prompt", promptText)} onToggleExpand={() => setExpanded((p) => ({ ...p, prompt: !p.prompt }))} />
                      ) : null}
                      {skillText ? (
                        <SkillDocSection kind="skill" content={skillText} copied={copiedWhich === "skill"} expanded={expanded.skill} labels={{ summary: t.skillMdSummary, copy: t.copySkill, copied: t.copiedSkill, expand: t.expandDoc, collapse: t.collapseDoc }} onCopy={() => handleCopy("skill", skillText)} onToggleExpand={() => setExpanded((p) => ({ ...p, skill: !p.skill }))} />
                      ) : null}
                    </div>
                  </div>
                  <OverlayScrollbar scrollRef={skillScrollRef} insetY={8} />
                </div>
              </div>
            </aside>
          ) : null}
        </div>
      </div>

      {!metrics.isMobile && controlsBody ? (
        <div ref={bottomHudRef} data-testid="front-controls-bar" inert={!chromeVisible || isSkillView} className="fixed z-[60] rounded-[14px] border border-white/[0.11] bg-[var(--bg-surface)]/92 px-5 py-3 shadow-[0_18px_48px_rgba(0,0,0,0.6)] backdrop-blur-md transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-opacity" style={{ left: `${metrics.dockLeft}px`, top: `${metrics.dockTop}px`, width: `${metrics.dockWidth}px`, opacity: chromeVisible && !isSkillView ? 1 : 0, transform: reducedMotion || (chromeVisible && !isSkillView) ? "translateY(0)" : "translateY(8px)", pointerEvents: chromeVisible && !isSkillView ? "auto" : "none" }}>
          {controlsBody}
        </div>
      ) : null}
    </dialog>
  );
}
