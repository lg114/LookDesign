"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Heart, X } from "lucide-react";
import { getCachedSpecimenDocs, loadSpecimenDocs, type Specimen, type SpecimenDocs } from "@/data/specimens";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";
import { SpecimenExportPanel, renderRichInline } from "@/components/DocMarkdown";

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
  const padX = vw < 520 ? 16 : vw < 900 ? 28 : 48;
  const padY = vh < 680 ? 20 : 40;
  const stageW = Math.round(Math.max(280, Math.min(vw - padX * 2, 580)));
  const maxH = Math.round(Math.max(420, Math.min(vh - padY * 2, 760)));
  const estH = Math.min(maxH, 580);
  const stageMediaH = Math.round(Math.max(220, Math.min(300, vh * 0.34)));
  return {
    stageRect: {
      left: Math.round((vw - stageW) / 2),
      top: Math.round((vh - estH) / 2),
      width: stageW,
      height: estH,
    },
    maxH,
    stageMediaH,
  };
}

function splitSpecNote(text: string): { label: string | null; body: string } {
  const m = text.match(/^([^:`：]{2,22})[：:]\s*(.*)$/);
  if (!m) return { label: null, body: text };
  return { label: m[1].trim(), body: m[2].trim() };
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
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const copyTimerRef = useRef<number | null>(null);
  const closingRef = useRef(false);

  const [phase, setPhase] = useState<"idle" | "entering" | "open" | "closing">("idle");
  const [transform, setTransform] = useState("none");
  const [fadeOnly, setFadeOnly] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(false);
  const [metrics, setMetrics] = useState(() => computeMetrics(1440, 900));
  const [loadedDocs, setLoadedDocs] = useState<SpecimenDocs | null>(null);
  const [copiedWhich, setCopiedWhich] = useState<"prompt" | "code" | null>(null);

  const t = MESSAGES[locale];
  const reducedMotion = usePrefersReducedMotion();
  const promptText = loadedDocs?.prompt ?? specimen?.prompt;
  const codeText = loadedDocs?.code ?? specimen?.code ?? loadedDocs?.skillMd ?? specimen?.skillMd;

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

    const next = computeMetrics(window.innerWidth, window.innerHeight);
    setMetrics(next);
    if (!dialog.open) { dialog.showModal(); dialog.focus({ preventScroll: true }); }
    if (scrollRef.current) scrollRef.current.scrollTop = 0;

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

    let downOut = false;
    const isOut = (target: EventTarget | null) => !shellRef.current?.contains(target as Node | null);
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

  const handleCopy = useCallback(async (which: "prompt" | "code", text: string) => {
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

  const isZh = locale === "zh-CN";
  const title = isZh ? specimen.titleZh : specimen.titleEn;
  const intro = isZh ? specimen.introZh : specimen.introEn;
  const notes = isZh ? specimen.designNotesZh : specimen.designNotesEn;
  const headingId = `specimen-modal-title-${specimen.id}`;

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-labelledby={headingId}
      className="look-dialog look-dialog-stage focus:outline-none"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {copiedWhich === "prompt" ? t.copiedPrompt : copiedWhich === "code" ? t.copiedCode : ""}
      </span>

      <div
        ref={shellRef}
        data-testid="specimen-stage-shell"
        className="relative z-50 flex flex-col overflow-hidden rounded-[24px]"
        style={{
          width: `${metrics.stageRect.width}px`,
          maxHeight: `${metrics.maxH}px`,
          transformOrigin: "center center",
          transform: fadeOnly ? (!reducedMotion && (!chromeVisible || phase === "closing") ? "scale(0.97)" : "scale(1)") : transform,
          transition:
            phase === "entering"
              ? "transform 320ms cubic-bezier(0.22,1,0.36,1), opacity 200ms ease"
              : phase === "closing"
                ? "transform 220ms cubic-bezier(0.32,0,0.2,1), opacity 170ms ease"
                : "none",
          willChange: phase === "entering" || phase === "closing" ? "transform, opacity" : "auto",
          backgroundColor: "#151515",
          boxShadow: chromeVisible ? "0 32px 96px rgba(0, 0, 0, 0.72)" : "none",
          opacity: phase === "closing" || (fadeOnly && !chromeVisible) ? 0 : 1,
        }}
      >
        {/* Subtle Floating Close Button (Pinned Top-Right) */}
        <button
          type="button"
          onClick={triggerClose}
          aria-label={t.close}
          className="absolute top-3.5 right-3.5 z-30 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-white/60 backdrop-blur-md transition-[opacity,background-color,color,transform] duration-150 ease-out hover:bg-white/[0.12] hover:text-white enabled:active:scale-[0.95] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
          style={{ opacity: chromeVisible ? 1 : 0, pointerEvents: chromeVisible ? "auto" : "none" }}
        >
          <X className="h-[15px] w-[15px]" strokeWidth={1.75} aria-hidden="true" />
        </button>

        {/* Single Unified Scroll Flow: Top Full-Bleed Demo -> Compact Header + 3-Col Spec Strip + Export */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div
            ref={scrollRef}
            tabIndex={0}
            role="region"
            aria-label={title}
            className="overlay-scroll-native max-h-[inherit] overflow-y-auto overscroll-contain focus-visible:outline-none"
            style={{ maxHeight: `${metrics.maxH}px` }}
          >
            {/* Top Pure Dark Interactive Demo Stage */}
            <div
              data-testid="front-media-stage"
              className="relative w-full shrink-0 overflow-hidden"
              style={{
                height: `${metrics.stageMediaH}px`,
                background: specimen.stageBackdrop ?? "#0D0D0D",
              }}
            >
              <SpecimenPreview
                specimen={specimen}
                locale={locale}
                playing={phase === "open" && !reducedMotion}
                interactive
                large
              />
            </div>

            {/* Bottom Integrated Sheet: Title + 1-Line Subtitle -> 3-Col Spec Strip -> Compact Export */}
            <section
              data-testid="specimen-sheet"
              className="flex flex-col px-5 pt-5 pb-5 text-[var(--ink-primary)] transition-opacity duration-200 sm:px-6 sm:pb-6"
              style={{ opacity: chromeVisible ? 1 : 0, pointerEvents: chromeVisible ? "auto" : "none" }}
            >
              {/* Grouped Header Unit: Title + Like + Crisp 1-Sentence Subtitle */}
              <div className="flex flex-col gap-1">
                <header className="flex items-center justify-between gap-3">
                  <h1
                    id={headingId}
                    className="min-w-0 flex-1 truncate text-[1.125rem] leading-[1.3] font-semibold tracking-[-0.02em] text-white"
                  >
                    {title}
                  </h1>
                  <button
                    type="button"
                    onClick={onToggleLike}
                    aria-label={t.likeSpecimen(title)}
                    aria-pressed={isLiked}
                    className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[color,background-color,transform] duration-150 ease-out hover:bg-white/[0.08] enabled:active:scale-[0.95] [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 ${
                      isLiked ? "text-[var(--state-liked)]" : "text-[var(--ink-muted)] hover:text-[var(--state-liked)]"
                    }`}
                  >
                    <Heart className="h-[15.5px] w-[15.5px]" strokeWidth={1.7} fill={isLiked ? "currentColor" : "none"} aria-hidden="true" />
                  </button>
                </header>

                {intro ? (
                  <p data-testid="skill-intro" className="text-[0.84375rem] leading-[1.55] text-pretty text-white/55">
                    {renderRichInline(intro, false)}
                  </p>
                ) : null}
              </div>

              {/* 3-Column Scannable Matte Spec Strip */}
              {notes?.length ? (
                <dl data-testid="skill-highlights" className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {notes.map((item, idx) => {
                    const { label, body } = splitSpecNote(item);
                    return (
                      <div
                        key={idx}
                        className="flex flex-col gap-0.5 rounded-[12px] bg-white/[0.035] px-3.5 py-2.5"
                      >
                        {label ? (
                          <dt className="text-[0.6875rem] leading-[1.35] font-medium text-white/40">
                            {label}
                          </dt>
                        ) : null}
                        <dd className="text-[0.8125rem] leading-[1.4] font-medium tracking-[-0.01em] text-white/88">
                          {renderRichInline(body, false)}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              ) : null}

              {promptText || codeText ? (
                <div className="mt-3.5">
                  <SpecimenExportPanel
                    key={specimen.id}
                    promptText={promptText}
                    codeText={codeText}
                    copiedWhich={copiedWhich}
                    labels={{
                      copyPrompt: t.copyPrompt,
                      copiedPrompt: t.copiedPrompt,
                      copyCode: t.copyCode,
                      copiedCode: t.copiedCode,
                      previewPrompt: isZh ? "预览 Prompt" : "Preview prompt",
                      previewCode: isZh ? "查看源码" : "Preview code",
                      hidePreview: isZh ? "收起" : "Hide",
                    }}
                    onCopy={handleCopy}
                  />
                </div>
              ) : null}
            </section>
          </div>
          <OverlayScrollbar scrollRef={scrollRef} insetY={12} />
        </div>
      </div>
    </dialog>
  );
}
