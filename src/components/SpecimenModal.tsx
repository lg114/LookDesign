"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  Copy,
  Heart,
  Share2,
  X,
} from "lucide-react";
import type { Specimen } from "@/data/specimens";
import { formatCompactCount, MESSAGES, type Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";

export interface ModalRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface SpecimenModalProps {
  specimen: Specimen | null;
  sourceRect: ModalRect | null;
  getLiveOriginRect: (specimenId: string) => ModalRect | null;
  locale: Locale;
  isLiked: boolean;
  isSaved: boolean;
  onToggleLike: () => void;
  onToggleSave: () => void;
  onRequestClose: () => void;
}

type AnimPhase = "idle" | "flipping" | "expanding" | "open" | "closing-fade" | "closing-flip";

function computeTargetRect(vw: number, vh: number): ModalRect {
  const w = vw * 0.95;
  const h = vh * 0.95;
  return { left: (vw - w) / 2, top: (vh - h) / 2, width: w, height: h };
}

/** Pulls edge-hugging cards slightly inward (>= 16px safe margin) so 3D flip never clips */
function clampSafeSourceRect(rect: ModalRect, vw: number, vh: number): ModalRect {
  const pad = 16;
  const width = Math.min(rect.width, vw - pad * 2);
  const height = Math.min(rect.height, vh - pad * 2);
  const left = Math.max(pad, Math.min(rect.left, vw - pad - width));
  const top = Math.max(pad, Math.min(rect.top, vh - pad - height));
  return { left, top, width, height };
}

/** Renders inline backtick spans cleanly without heavy boxes */
function renderInlineCode(text: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded bg-white/[0.07] px-1.5 py-[1px] font-mono text-[11.5px] text-[var(--ink-primary)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    // Render **bold** subtly
    const boldParts = part.split(/(\*\*[^*]+\*\*)/g);
    return boldParts.map((bp, bIdx) => {
      if (bp.startsWith("**") && bp.endsWith("**")) {
        return (
          <strong key={`${idx}-${bIdx}`} className="font-medium text-[var(--ink-primary)]">
            {bp.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={`${idx}-${bIdx}`}>{bp}</React.Fragment>;
    });
  });
}

/** Lightweight editorial renderer for SKILL.md (replaces heavy bordered <pre> box) */
function EditorialSkillReader({ markdown }: { markdown: string }) {
  const lines = markdown.split("\n");
  return (
    <div className="space-y-2.5 text-[13.5px] leading-[1.65] text-[var(--ink-body)]">
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return null;
        if (line.startsWith("# ")) {
          return (
            <div
              key={i}
              className="pt-1 text-[13px] font-medium tracking-[-0.01em] text-[var(--ink-primary)]"
            >
              {line.slice(2)}
            </div>
          );
        }
        if (line.startsWith("## ")) {
          return (
            <div
              key={i}
              className="pt-3 text-[12px] font-medium text-[var(--ink-secondary)] first:pt-0"
            >
              {line.slice(3)}
            </div>
          );
        }
        if (line.startsWith("- ")) {
          return (
            <div key={i} className="flex gap-2.5">
              <span
                aria-hidden="true"
                className="mt-[9px] h-[3.5px] w-[3.5px] shrink-0 rounded-full bg-white/35"
              />
              <span className="min-w-0 flex-1">{renderInlineCode(line.slice(2))}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineCode(line)}</p>;
      })}
    </div>
  );
}

export function SpecimenModal({
  specimen,
  sourceRect,
  getLiveOriginRect,
  locale,
  isLiked,
  isSaved,
  onToggleLike,
  onToggleSave,
  onRequestClose,
}: SpecimenModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const rightPaneScrollRef = useRef<HTMLElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const closingRef = useRef(false);

  const [phase, setPhase] = useState<AnimPhase>("idle");
  const [boxRect, setBoxRect] = useState<ModalRect | null>(null);
  const [rotateDeg, setRotateDeg] = useState(0);
  const [contentVisible, setContentVisible] = useState(false);
  const [fadeOnlyMode, setFadeOnlyMode] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(1440);

  // Copy feedback
  const [copiedSkill, setCopiedSkill] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const t = MESSAGES[locale];

  const hasSkill = Boolean(specimen?.skillMd);
  const hasNotes = Boolean(specimen?.designNotesZh && specimen.designNotesZh.length > 0);
  const isSingleColumn = Boolean(specimen && !hasSkill && !hasNotes);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewportWidth(vw);
      if (phase === "open") {
        setBoxRect(computeTargetRect(vw, vh));
      }
    };
    handleResize();
    window.addEventListener("resize", handleResize, { passive: true });
    return () => window.removeEventListener("resize", handleResize);
  }, [phase]);

  // Open orchestration: 180deg flip (0-240ms) overlapped with expand (190-460ms)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!specimen || !dialog) return;

    clearTimers();
    closingRef.current = false;
    setCopiedSkill(false);
    setCopiedLink(false);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewportWidth(vw);

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = computeTargetRect(vw, vh);

    if (!dialog.open) {
      dialog.showModal();
    }

    if (prefersReduced || !sourceRect) {
      setFadeOnlyMode(true);
      setBoxRect(target);
      setRotateDeg(180);
      setContentVisible(false);
      setPhase("expanding");

      const t1 = window.setTimeout(() => {
        setContentVisible(true);
        setPhase("open");
      }, 40);
      timersRef.current.push(t1);
      return () => clearTimers();
    }

    setFadeOnlyMode(false);
    const safeStart = clampSafeSourceRect(sourceRect, vw, vh);
    setBoxRect(safeStart);
    setRotateDeg(0);
    setContentVisible(false);
    setPhase("flipping");

    const raf = requestAnimationFrame(() => {
      setRotateDeg(180);
    });

    const tExpand = window.setTimeout(() => {
      setPhase("expanding");
      setBoxRect(target);
    }, 190);

    const tReveal = window.setTimeout(() => {
      setContentVisible(true);
    }, 340);

    const tOpen = window.setTimeout(() => {
      setPhase("open");
    }, 460);

    timersRef.current.push(tExpand, tReveal, tOpen);

    return () => {
      cancelAnimationFrame(raf);
      clearTimers();
    };
  }, [specimen, sourceRect, clearTimers]);

  // Animated reverse close (~320ms)
  const triggerClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (!specimen || !dialog || closingRef.current) return;
    closingRef.current = true;
    clearTimers();

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const liveOrigin = getLiveOriginRect(specimen.id);
    const canReverseFlip = !prefersReduced && !fadeOnlyMode && Boolean(liveOrigin);

    if (!canReverseFlip || !liveOrigin) {
      setContentVisible(false);
      setPhase("closing-fade");
      const tDone = window.setTimeout(() => {
        if (dialog.open) dialog.close();
        setPhase("idle");
        onRequestClose();
      }, 170);
      timersRef.current.push(tDone);
      return;
    }

    setContentVisible(false);
    setPhase("closing-fade");

    const tFlipBack = window.setTimeout(() => {
      const safeBack = clampSafeSourceRect(liveOrigin, window.innerWidth, window.innerHeight);
      setPhase("closing-flip");
      setBoxRect(safeBack);
      setRotateDeg(0);
    }, 80);

    const tDone = window.setTimeout(() => {
      if (dialog.open) dialog.close();
      setPhase("idle");
      onRequestClose();
    }, 320);

    timersRef.current.push(tFlipBack, tDone);
  }, [specimen, fadeOnlyMode, getLiveOriginRect, clearTimers, onRequestClose]);

  // Intercept native Esc / cancel + light-dismiss pointerdown/pointerup outside shell
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (e: Event) => {
      e.preventDefault();
      triggerClose();
    };

    let pressedOutside = false;
    const isOutsideShell = (e: PointerEvent) => {
      const shell = shellRef.current;
      if (!shell) return false;
      const r = shell.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutsideShell(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutsideShell(e)) {
        triggerClose();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [triggerClose]);

  const copyText = useCallback(async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    onDone();
  }, []);

  const isDesktopSplit = viewportWidth >= 960 && !isSingleColumn;
  const isTablet = viewportWidth >= 640 && viewportWidth < 960;
  const isMobile = viewportWidth < 640;

  const gridColsStyle = useMemo(() => {
    if (!isDesktopSplit) return undefined;
    return viewportWidth >= 1280
      ? "minmax(0, 1fr) clamp(380px, 32%, 460px)"
      : "minmax(0, 1fr) 360px";
  }, [isDesktopSplit, viewportWidth]);

  if (!specimen) {
    return (
      <dialog
        ref={dialogRef}
        className="look-dialog"
        {...({ closedby: "any" } as Record<string, string>)}
      />
    );
  }

  const title = locale === "zh-CN" ? specimen.titleZh : specimen.titleEn;
  const notes = locale === "zh-CN" ? specimen.designNotesZh : specimen.designNotesEn;
  const displayLikes = specimen.likes + (isLiked ? 1 : 0);

  const shellTransition =
    phase === "flipping"
      ? "none"
      : phase === "expanding"
        ? "left 270ms cubic-bezier(0.22,1,0.36,1), top 270ms cubic-bezier(0.22,1,0.36,1), width 270ms cubic-bezier(0.22,1,0.36,1), height 270ms cubic-bezier(0.22,1,0.36,1), opacity 180ms ease, transform 180ms ease"
        : phase === "closing-flip"
          ? "left 230ms cubic-bezier(0.32,0,0.2,1), top 230ms cubic-bezier(0.32,0,0.2,1), width 230ms cubic-bezier(0.32,0,0.2,1), height 230ms cubic-bezier(0.32,0,0.2,1)"
          : "opacity 160ms ease, transform 160ms ease";

  const flipTransition =
    phase === "flipping" || phase === "expanding"
      ? "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)"
      : phase === "closing-flip"
        ? "transform 220ms cubic-bezier(0.32, 0, 0.2, 1)"
        : "none";

  const headingId = `specimen-modal-title-${specimen.id}`;

  /** Shared borderless action icon cluster (Like / Save / Share / Close) */
  const renderActionIcons = (includeClose = true) => (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onToggleLike}
        aria-label={t.likesLabel}
        className={`inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2 text-[13px] tabular-nums transition-colors ${
          isLiked
            ? "text-[var(--state-liked)]"
            : "text-[var(--ink-muted)] hover:text-[var(--state-liked)]"
        }`}
      >
        <Heart
          className="h-[15px] w-[15px]"
          strokeWidth={1.6}
          fill={isLiked ? "currentColor" : "none"}
          aria-hidden="true"
        />
        <span>{formatCompactCount(displayLikes, locale)}</span>
      </button>

      {/* Direct 1-click Save Toggle */}
      <button
        type="button"
        onClick={onToggleSave}
        aria-label={isSaved ? t.saved : t.save}
        title={isSaved ? t.saved : t.save}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-[6px] transition-colors ${
          isSaved
            ? "text-[var(--accent-cobalt)]"
            : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        }`}
      >
        <Bookmark
          className="h-[15px] w-[15px]"
          strokeWidth={1.6}
          fill={isSaved ? "currentColor" : "none"}
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        aria-label={t.share}
        onClick={() => {
          const url = `${window.location.origin}/s/${specimen.slug}`;
          copyText(url, () => {
            setCopiedLink(true);
            window.setTimeout(() => setCopiedLink(false), 1800);
          });
        }}
        className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
      >
        {copiedLink ? (
          <Check className="h-[15px] w-[15px] text-[var(--state-copied)]" strokeWidth={1.8} aria-hidden="true" />
        ) : (
          <Share2 className="h-[15px] w-[15px]" strokeWidth={1.6} aria-hidden="true" />
        )}
      </button>

      {includeClose ? (
        <>
          <span aria-hidden="true" className="mx-1 h-3.5 w-px bg-white/10" />
          <button
            type="button"
            onClick={triggerClose}
            aria-label={t.close}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          </button>
        </>
      ) : null}
    </div>
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      className="look-dialog"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      {boxRect ? (
        <div
          ref={shellRef}
          className="flip-stage fixed z-50"
          style={{
            left: `${boxRect.left}px`,
            top: `${boxRect.top}px`,
            width: `${boxRect.width}px`,
            height: `${boxRect.height}px`,
            transition: shellTransition,
            opacity:
              fadeOnlyMode && (phase === "closing-fade" || (!contentVisible && phase !== "open"))
                ? 0
                : 1,
            transform:
              fadeOnlyMode && (phase === "closing-fade" || (!contentVisible && phase !== "open"))
                ? "scale(0.96)"
                : "scale(1)",
          }}
        >
          <div
            className="flip-card-inner relative h-full w-full"
            style={{
              transform: `rotateY(${rotateDeg}deg)`,
              transition: flipTransition,
            }}
          >
            {/* Front Face: pure specimen snapshot shown during 0deg -> 90deg */}
            <div className="flip-face absolute inset-0 overflow-hidden rounded-[10px] border border-[var(--hairline-hover)] bg-[var(--bg-surface)]">
              <SpecimenPreview
                specimen={specimen}
                playing={false}
                controlledProgress={specimen.posterProgress}
              />
            </div>

            {/* Back Face: Frameless Darkroom Specimen Loupe (90deg -> 180deg) */}
            <div className="flip-face flip-face-back absolute inset-0 flex flex-col overflow-hidden rounded-[14px] border border-[var(--hairline-modal)] bg-[var(--bg-surface)] text-[var(--ink-primary)]">
              {/* Quiet backface skeleton visible mid-flip */}
              {!contentVisible ? (
                <div className="flex h-full w-full flex-col justify-between p-6">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      {specimen.id}
                    </span>
                    <span className="h-[5px] w-[5px] rounded-full bg-[var(--accent-cobalt)]" />
                  </div>
                  <div className="font-mono text-[10px] tracking-widest text-white/25">
                    LOOKDESIGN
                  </div>
                </div>
              ) : null}

              {/* Decoupled Content Layer */}
              <div
                className="absolute inset-0 flex flex-col overflow-hidden transition-opacity duration-150"
                style={{
                  opacity: contentVisible ? 1 : 0,
                  pointerEvents: contentVisible ? "auto" : "none",
                }}
              >
                {/* Compact Header ONLY for Tablet/Mobile or Single-Column Pure Media */}
                {!isDesktopSplit ? (
                  <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] px-4 md:px-6">
                    <div className="flex min-w-0 items-baseline gap-2.5">
                      <h1
                        id={headingId}
                        className="truncate text-[16px] font-medium tracking-[-0.015em] text-[var(--ink-primary)] md:text-[18px]"
                      >
                        {title}
                      </h1>
                      <span className="hidden shrink-0 font-mono text-[11px] text-[var(--ink-muted)] sm:inline">
                        {specimen.id}
                      </span>
                    </div>
                    {isMobile ? (
                      <button
                        type="button"
                        onClick={triggerClose}
                        aria-label={t.close}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                      >
                        <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                      </button>
                    ) : (
                      renderActionIcons(true)
                    )}
                  </header>
                ) : null}

                {/* Main Split / Stacked Body */}
                <div
                  className={
                    isDesktopSplit
                      ? "grid min-h-0 flex-1 overflow-hidden"
                      : "flex min-h-0 flex-1 flex-col overflow-hidden"
                  }
                  style={gridColsStyle ? { gridTemplateColumns: gridColsStyle } : undefined}
                >
                  {/* LEFT / TOP: Pure Darkroom Cinema Stage (No Header Bar Cutting Across!) */}
                  <div
                    className={`flex flex-col overflow-hidden bg-[var(--bg-stage)] ${
                      isDesktopSplit
                        ? "h-full px-7 py-6"
                        : isSingleColumn
                          ? "min-h-0 flex-1 px-5 py-5 md:px-8 md:py-6"
                          : "shrink-0 border-b border-white/[0.06] px-4 py-3.5"
                    }`}
                    style={
                      !isDesktopSplit && !isSingleColumn
                        ? {
                            height: isTablet
                              ? "clamp(240px, 42vh, 390px)"
                              : "clamp(200px, 36vh, 290px)",
                          }
                        : undefined
                    }
                  >
                    {/* Artwork Frame centered with symmetrical darkroom breathing room */}
                    <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
                      <div
                        className="relative max-h-full max-w-full overflow-hidden rounded-[10px] border border-white/[0.08] bg-[var(--bg-void)]"
                        style={{
                          aspectRatio: `${specimen.aspectRatio}`,
                          height: specimen.aspectRatio < 1 ? "100%" : "auto",
                          width: specimen.aspectRatio >= 1 ? "100%" : "auto",
                        }}
                      >
                        <SpecimenPreview
                          specimen={specimen}
                          playing={phase === "open"}
                          large
                        />
                      </div>
                    </div>
                  </div>

                  {/* RIGHT / BOTTOM: Quiet Editorial Spec Sheet (Zero Box Clutter) */}
                  {!isSingleColumn ? (
                    <div
                      className={`relative min-h-0 flex-1 overflow-hidden bg-[var(--bg-surface)] ${
                        isDesktopSplit ? "border-l border-white/[0.06]" : ""
                      }`}
                    >
                      <aside
                        ref={rightPaneScrollRef}
                        className="overlay-scroll-native h-full overflow-y-auto overscroll-contain bg-[var(--bg-surface)]"
                      >
                        {/* Sticky Editorial Header + Monochrome Copy Delivery */}
                        <div className="sticky top-0 z-10 border-b border-white/[0.06] bg-[var(--bg-surface)]/95 px-5 pt-4 pb-4 backdrop-blur-md md:px-6 md:pt-5">
                          {isDesktopSplit ? (
                            <>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] tracking-wide text-[var(--ink-muted)]">
                                  {specimen.id}
                                </span>
                                {renderActionIcons(true)}
                              </div>
                              <h1
                                id={headingId}
                                className="mt-2.5 text-[19px] leading-[1.35] font-medium tracking-[-0.015em] text-[var(--ink-primary)]"
                              >
                                {title}
                              </h1>
                            </>
                          ) : null}

                          {hasSkill && specimen.skillMd ? (
                            <div className={isDesktopSplit ? "mt-4" : ""}>
                              {/* Inverted Gallery White Primary CTA */}
                              <button
                                type="button"
                                onClick={() =>
                                  copyText(specimen.skillMd!, () => {
                                    setCopiedSkill(true);
                                    window.setTimeout(() => setCopiedSkill(false), 1800);
                                  })
                                }
                                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-[8px] bg-[var(--ink-primary)] px-4 text-[13px] font-medium text-black transition-opacity hover:opacity-90"
                              >
                                {copiedSkill ? (
                                  <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                                )}
                                <span>{copiedSkill ? t.copiedSkill : t.copySkill}</span>
                              </button>
                            </div>
                          ) : null}
                        </div>

                        {/* Scrollable Editorial Content — Pure SKILL.md or Design Notes */}
                        <div className="px-5 pt-5 pb-10 md:px-6">
                          {hasSkill && specimen.skillMd ? (
                            <EditorialSkillReader markdown={specimen.skillMd} />
                          ) : notes && notes.length > 0 ? (
                            <ul className="space-y-3 text-[13.5px] leading-[1.68] text-[var(--ink-body)]">
                              {notes.map((line, i) => (
                                <li key={i} className="flex gap-2.5">
                                  <span
                                    aria-hidden="true"
                                    className="mt-[9px] h-[3.5px] w-[3.5px] shrink-0 rounded-full bg-white/35"
                                  />
                                  <span>{line}</span>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      </aside>
                      <OverlayScrollbar scrollRef={rightPaneScrollRef} insetY={8} />
                    </div>
                  ) : null}
                </div>

                {/* Mobile Sticky Bottom Bar (< 640px) */}
                {isMobile ? (
                  <footer className="flex h-12 shrink-0 items-center justify-between border-t border-white/[0.06] bg-[var(--bg-surface)] px-4">
                    {renderActionIcons(false)}
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      {specimen.id}
                    </span>
                  </footer>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
