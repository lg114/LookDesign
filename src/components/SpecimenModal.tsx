"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  Copy,
  FlipHorizontal2,
  Heart,
  RotateCcw,
  X,
} from "lucide-react";
import type { Specimen, SpecimenControl } from "@/data/specimens";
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

type AnimPhase = "idle" | "entering" | "open" | "flipping" | "closing";

const CONTROLS_SINGLE_ROW_H = 56;
const CONTROLS_WRAPPED_H = 88;
const MOBILE_HEADER_H = 44;

interface FrontLayoutMetrics {
  rect: ModalRect;
  isSplit: boolean;
  sideW: number;
  mobileHeaderH: number;
  mobileDetailsH: number;
  controlsH: number;
  wrappedControls: boolean;
}

/**
 * Computes the centered front modal rect:
 * - Desktop (>= 768px): Left-Right split. Left column = flush aspect-ratio media (zero black margins)
 *   + conditional bottom parameter strip; Right column = fixed-width card details panel.
 * - Mobile (< 768px): Top-Bottom stack preserving exact media aspectRatio edge-to-edge.
 */
function computeFrontMetrics(
  vw: number,
  vh: number,
  aspectRatio: number,
  controlCount: number
): FrontLayoutMetrics {
  const hasControls = controlCount > 0;
  const isSplit = vw >= 768;

  if (isSplit) {
    const sideW = vw >= 1120 ? 336 : 292;
    const maxTotalW = Math.min(vw * 0.92, 1260);
    const maxTotalH = Math.round(vh * 0.88);
    const maxMediaW = Math.max(300, maxTotalW - sideW);

    const solveSplit = (controlsH: number) => {
      const maxMediaH = Math.max(240, maxTotalH - controlsH);
      let mediaW = maxMediaW;
      let mediaH = mediaW / aspectRatio;
      if (mediaH > maxMediaH) {
        mediaH = maxMediaH;
        mediaW = mediaH * aspectRatio;
      }
      if (mediaW > maxMediaW) {
        mediaW = maxMediaW;
        mediaH = mediaW / aspectRatio;
      }
      return { mediaW, mediaH };
    };

    let wrappedControls = false;
    let controlsH = hasControls ? CONTROLS_SINGLE_ROW_H : 0;
    let { mediaW, mediaH } = solveSplit(controlsH);

    if (hasControls && ((controlCount >= 3 && mediaW < 500) || (controlCount >= 2 && mediaW < 340))) {
      wrappedControls = true;
      controlsH = CONTROLS_WRAPPED_H;
      ({ mediaW, mediaH } = solveSplit(controlsH));
    }

    const totalW = Math.round(mediaW + sideW);
    const totalH = Math.round(mediaH + controlsH);

    return {
      rect: {
        left: Math.round((vw - totalW) / 2),
        top: Math.round((vh - totalH) / 2),
        width: totalW,
        height: totalH,
      },
      isSplit: true,
      sideW,
      mobileHeaderH: 0,
      mobileDetailsH: 0,
      controlsH,
      wrappedControls,
    };
  }

  // Mobile (< 768px) stacked layout: exact aspect-ratio media on top + optional controls + details below
  const maxW = Math.round(vw * 0.94);
  const maxH = Math.round(vh * 0.9);
  const mobileDetailsH = 190;
  const wrappedControls = hasControls && controlCount >= 3;
  const controlsH = hasControls
    ? wrappedControls
      ? CONTROLS_WRAPPED_H
      : CONTROLS_SINGLE_ROW_H
    : 0;
  const maxMediaH = Math.max(180, maxH - MOBILE_HEADER_H - controlsH - mobileDetailsH);

  let mediaW = maxW;
  let mediaH = mediaW / aspectRatio;
  if (mediaH > maxMediaH) {
    mediaH = maxMediaH;
    mediaW = mediaH * aspectRatio;
  }

  const totalW = Math.round(mediaW);
  const totalH = Math.round(MOBILE_HEADER_H + mediaH + controlsH + mobileDetailsH);

  return {
    rect: {
      left: Math.round((vw - totalW) / 2),
      top: Math.round((vh - totalH) / 2),
      width: totalW,
      height: totalH,
    },
    isSplit: false,
    sideW: 0,
    mobileHeaderH: MOBILE_HEADER_H,
    mobileDetailsH,
    controlsH,
    wrappedControls,
  };
}

/**
 * Computes an independent editorial reading sheet rect for the flipped back face,
 * completely decoupled from the front artwork's aspect ratio and sized to the document
 * length (scrollable when long, never leaving an awkward empty half-page when concise).
 */
function computeBackRect(vw: number, vh: number, specimen: Specimen): ModalRect {
  const width = Math.round(Math.min(680, vw * 0.92));
  const maxHeight = Math.round(Math.min(720, vh * 0.86));
  const minHeight = Math.min(380, maxHeight);

  const lineCount = specimen.skillMd
    ? specimen.skillMd
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean).length
    : (specimen.designNotesZh?.length ?? 4);

  const estimated = 184 + lineCount * 34;
  const height = Math.round(Math.max(minHeight, Math.min(maxHeight, estimated)));

  return {
    left: Math.round((vw - width) / 2),
    top: Math.round((vh - height) / 2),
    width,
    height,
  };
}

/**
 * Wraps the wall card's exact media rect with fixed chrome offsets so the inner media
 * box aligns pixel-for-pixel with the wall card at t=0 and preserves exact aspectRatio
 * across every single frame of the translate/expand transition.
 */
function makeShellOriginRect(mediaRect: ModalRect, metrics: FrontLayoutMetrics): ModalRect {
  if (metrics.isSplit) {
    return {
      left: mediaRect.left,
      top: mediaRect.top,
      width: mediaRect.width + metrics.sideW,
      height: mediaRect.height + metrics.controlsH,
    };
  }
  return {
    left: mediaRect.left,
    top: mediaRect.top - metrics.mobileHeaderH,
    width: mediaRect.width,
    height: mediaRect.height + metrics.mobileHeaderH + metrics.controlsH + metrics.mobileDetailsH,
  };
}

function buildDefaultParams(controls?: SpecimenControl[]): Record<string, number> {
  if (!controls || controls.length === 0) return {};
  const next: Record<string, number> = {};
  for (const ctrl of controls) {
    next[ctrl.key] = ctrl.defaultValue;
  }
  return next;
}

function formatParamValue(ctrl: SpecimenControl, value: number): string {
  const decimals = ctrl.step < 1 ? (String(ctrl.step).split(".")[1]?.length ?? 1) : 0;
  const formatted = decimals > 0 ? Number(value.toFixed(decimals)).toString() : String(Math.round(value));
  return ctrl.unit ? `${formatted}${ctrl.unit}` : formatted;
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

/** Lightweight editorial renderer for SKILL.md */
function EditorialSkillReader({ markdown }: { markdown: string }) {
  const lines = markdown.split("\n");
  return (
    <div className="space-y-2.5 text-[13.5px] leading-[1.68] text-[var(--ink-body)]">
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return null;
        if (line.startsWith("# ")) {
          return (
            <div
              key={i}
              className="pt-1 text-[14px] font-medium tracking-[-0.01em] text-[var(--ink-primary)]"
            >
              {line.slice(2)}
            </div>
          );
        }
        if (line.startsWith("## ")) {
          return (
            <div
              key={i}
              className="pt-3.5 text-[12px] font-medium text-[var(--ink-secondary)] first:pt-0"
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
  const detailsScrollRef = useRef<HTMLDivElement | null>(null);
  const backScrollRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const closingRef = useRef(false);

  const [phase, setPhase] = useState<AnimPhase>("idle");
  const [boxRect, setBoxRect] = useState<ModalRect | null>(null);
  const [chromeVisible, setChromeVisible] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [closingFromBack, setClosingFromBack] = useState(false);
  const [fadeOnlyMode, setFadeOnlyMode] = useState(false);
  const [frontMetrics, setFrontMetrics] = useState<FrontLayoutMetrics>({
    rect: { left: 0, top: 0, width: 960, height: 680 },
    isSplit: true,
    sideW: 336,
    mobileHeaderH: 0,
    mobileDetailsH: 0,
    controlsH: 0,
    wrappedControls: false,
  });

  // Live motion parameter state (preserved across front <-> back flips)
  const [params, setParams] = useState<Record<string, number>>({});

  // Copy feedback
  const [copiedSkill, setCopiedSkill] = useState(false);

  const t = MESSAGES[locale];

  const controls = specimen?.controls;
  const hasControls = Boolean(controls && controls.length > 0);
  const hasSkill = Boolean(specimen?.skillMd);

  const isParamsModified = useMemo(() => {
    if (!controls || controls.length === 0) return false;
    return controls.some((ctrl) => {
      const current = params[ctrl.key];
      return current !== undefined && Math.abs(current - ctrl.defaultValue) > 0.0001;
    });
  }, [controls, params]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  // Recompute front/back geometry cleanly on viewport resize
  useEffect(() => {
    if (!specimen) return;
    const handleResize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const nextFront = computeFrontMetrics(
        vw,
        vh,
        specimen.aspectRatio,
        specimen.controls?.length ?? 0
      );
      setFrontMetrics(nextFront);
      if (phase === "open" || phase === "flipping") {
        setBoxRect(flipped ? computeBackRect(vw, vh, specimen) : nextFront.rect);
      }
    };
    window.addEventListener("resize", handleResize, { passive: true });
    return () => window.removeEventListener("resize", handleResize);
  }, [specimen, phase, flipped]);

  // Open orchestration: Translate & expand front card to center first -> settle -> play motion
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!specimen || !dialog) return;

    clearTimers();
    closingRef.current = false;
    setCopiedSkill(false);
    setFlipped(false);
    setClosingFromBack(false);
    setParams(buildDefaultParams(specimen.controls));

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const metrics = computeFrontMetrics(
      vw,
      vh,
      specimen.aspectRatio,
      specimen.controls?.length ?? 0
    );
    setFrontMetrics(metrics);

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!dialog.open) {
      dialog.showModal();
      dialog.focus({ preventScroll: true });
    }

    if (prefersReduced || !sourceRect) {
      setFadeOnlyMode(true);
      setBoxRect(metrics.rect);
      setChromeVisible(false);
      setPhase("entering");

      const tReveal = window.setTimeout(() => {
        setChromeVisible(true);
      }, 24);
      const tOpen = window.setTimeout(() => {
        setPhase("open");
      }, prefersReduced ? 40 : 220);

      timersRef.current.push(tReveal, tOpen);
      return () => clearTimers();
    }

    setFadeOnlyMode(false);
    const startRect = makeShellOriginRect(sourceRect, metrics);
    setBoxRect(startRect);
    setChromeVisible(false);
    setPhase("entering");

    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setBoxRect(metrics.rect);
      });
    });

    const tChrome = window.setTimeout(() => {
      setChromeVisible(true);
    }, 150);

    // Strictly start live motion AFTER the 340ms expand animation lands in center
    const tOpen = window.setTimeout(() => {
      setPhase("open");
    }, 360);

    timersRef.current.push(tChrome, tOpen);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimers();
    };
  }, [specimen, sourceRect, clearTimers]);

  // Toggle between Front (Left live media + controls | Right card details) and Back (SKILL.md)
  const handleToggleFlip = useCallback(() => {
    if (!specimen || !hasSkill || closingRef.current) return;
    clearTimers();

    const nextFlipped = !flipped;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const nextFront = computeFrontMetrics(
      vw,
      vh,
      specimen.aspectRatio,
      specimen.controls?.length ?? 0
    );
    setFrontMetrics(nextFront);

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setFlipped(nextFlipped);
    setBoxRect(nextFlipped ? computeBackRect(vw, vh, specimen) : nextFront.rect);
    setPhase("flipping");

    if (nextFlipped && backScrollRef.current) {
      backScrollRef.current.scrollTop = 0;
    }

    const tSettle = window.setTimeout(() => {
      setPhase("open");
    }, prefersReduced ? 30 : 440);
    timersRef.current.push(tSettle);
  }, [specimen, hasSkill, flipped, clearTimers]);

  // Reverse shrink close back along the card's origin path
  const triggerClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (!specimen || !dialog || closingRef.current) return;
    closingRef.current = true;
    clearTimers();

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const liveOrigin = getLiveOriginRect(specimen.id);
    const canShrinkBack = !prefersReduced && !fadeOnlyMode && Boolean(liveOrigin);

    setChromeVisible(false);

    if (!canShrinkBack || !liveOrigin) {
      setPhase("closing");
      const tDone = window.setTimeout(() => {
        if (dialog.open) dialog.close();
        setPhase("idle");
        onRequestClose();
      }, prefersReduced ? 40 : 180);
      timersRef.current.push(tDone);
      return;
    }

    const wasFlipped = flipped;
    setClosingFromBack(wasFlipped);
    setPhase("closing");

    const backOrigin = makeShellOriginRect(liveOrigin, frontMetrics);

    const raf = requestAnimationFrame(() => {
      setFlipped(false);
      setBoxRect(backOrigin);
    });

    const duration = wasFlipped ? 340 : 280;
    const tDone = window.setTimeout(() => {
      cancelAnimationFrame(raf);
      if (dialog.open) dialog.close();
      setPhase("idle");
      onRequestClose();
    }, duration);

    timersRef.current.push(tDone);
  }, [specimen, fadeOnlyMode, flipped, frontMetrics, getLiveOriginRect, clearTimers, onRequestClose]);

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
  const categoryLabels = specimen.categories
    .map((cat) => (cat === "component" ? t.filterComponent : t.filterMotion))
    .join(" · ");
  const isPlayingFrontMotion = phase === "open" && !flipped;

  const shellTransition =
    phase === "entering"
      ? fadeOnlyMode
        ? "opacity 200ms ease, transform 200ms cubic-bezier(0.22,1,0.36,1)"
        : "left 340ms cubic-bezier(0.22,1,0.36,1), top 340ms cubic-bezier(0.22,1,0.36,1), width 340ms cubic-bezier(0.22,1,0.36,1), height 340ms cubic-bezier(0.22,1,0.36,1)"
      : phase === "flipping"
        ? "left 440ms cubic-bezier(0.22,1,0.36,1), top 440ms cubic-bezier(0.22,1,0.36,1), width 440ms cubic-bezier(0.22,1,0.36,1), height 440ms cubic-bezier(0.22,1,0.36,1)"
        : phase === "closing"
          ? fadeOnlyMode
            ? "opacity 170ms ease, transform 170ms ease"
            : `left ${closingFromBack ? 320 : 270}ms cubic-bezier(0.32,0,0.2,1), top ${closingFromBack ? 320 : 270}ms cubic-bezier(0.32,0,0.2,1), width ${closingFromBack ? 320 : 270}ms cubic-bezier(0.32,0,0.2,1), height ${closingFromBack ? 320 : 270}ms cubic-bezier(0.32,0,0.2,1)`
          : "none";

  const flipTransition =
    phase === "flipping"
      ? "transform 440ms cubic-bezier(0.22, 1, 0.36, 1)"
      : phase === "closing" && closingFromBack
        ? "transform 320ms cubic-bezier(0.32, 0, 0.2, 1)"
        : "none";

  const headingId = `specimen-modal-title-${specimen.id}`;

  const renderActionCluster = (showCount = true) => (
    <div className="flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        onClick={onToggleLike}
        aria-label={t.likesLabel}
        title={t.likesLabel}
        className={`inline-flex h-7 items-center gap-1 rounded-[6px] px-1.5 text-[12px] tabular-nums transition-colors ${
          isLiked
            ? "text-[var(--state-liked)]"
            : "text-[var(--ink-muted)] hover:text-[var(--state-liked)]"
        }`}
      >
        <Heart
          className="h-[14.5px] w-[14.5px]"
          strokeWidth={1.65}
          fill={isLiked ? "currentColor" : "none"}
          aria-hidden="true"
        />
        {showCount ? <span>{formatCompactCount(displayLikes, locale)}</span> : null}
      </button>

      <button
        type="button"
        onClick={onToggleSave}
        aria-label={isSaved ? t.saved : t.save}
        title={isSaved ? t.saved : t.save}
        className={`inline-flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors ${
          isSaved
            ? "text-[var(--accent-cobalt)]"
            : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        }`}
      >
        <Bookmark
          className="h-[14.5px] w-[14.5px]"
          strokeWidth={1.65}
          fill={isSaved ? "currentColor" : "none"}
          aria-hidden="true"
        />
      </button>
    </div>
  );

  const renderControlsStrip = () => {
    if (!hasControls || !controls) return null;
    return (
      <div
        data-testid="front-controls-bar"
        className={`flex shrink-0 items-center border-t bg-[var(--bg-surface)] px-4 transition-opacity duration-200 ${
          frontMetrics.wrappedControls
            ? "flex-wrap content-center gap-x-4 gap-y-1.5 py-2"
            : "gap-5"
        }`}
        style={{
          height: `${frontMetrics.controlsH}px`,
          borderColor: chromeVisible ? "rgba(255, 255, 255, 0.06)" : "transparent",
          opacity: chromeVisible ? 1 : 0,
          pointerEvents: chromeVisible && !flipped ? "auto" : "none",
        }}
      >
        {controls.map((ctrl) => {
          const value = params[ctrl.key] ?? ctrl.defaultValue;
          const pct = Math.max(
            0,
            Math.min(100, ((value - ctrl.min) / (ctrl.max - ctrl.min)) * 100)
          );
          const label = locale === "zh-CN" ? ctrl.labelZh : ctrl.labelEn;
          const inputId = `ctrl-${specimen.id}-${ctrl.key}`;
          return (
            <div
              key={ctrl.key}
              className={`flex min-w-0 flex-col justify-center gap-1 ${
                frontMetrics.wrappedControls ? "w-[calc(50%-18px)]" : "flex-1"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
                <label
                  htmlFor={inputId}
                  className="truncate font-medium text-[var(--ink-secondary)]"
                >
                  {label}
                </label>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--ink-primary)]">
                  {formatParamValue(ctrl, value)}
                </span>
              </div>
              <div className="relative flex h-4 items-center">
                <input
                  id={inputId}
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={value}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    setParams((prev) => ({ ...prev, [ctrl.key]: nextVal }));
                  }}
                  className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                />
                <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.14]">
                  <div
                    className="h-full rounded-full bg-[var(--ink-primary)]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/40 bg-[var(--ink-primary)] shadow-xs transition-shadow peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent-cobalt)] peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-[var(--bg-surface)]"
                  style={{ left: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setParams(buildDefaultParams(controls))}
          disabled={!isParamsModified}
          aria-label={t.resetParams}
          title={t.resetParams}
          className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-[6px] px-2 text-[11.5px] font-medium transition-opacity ${
            isParamsModified
              ? "text-[var(--ink-secondary)] opacity-100 hover:bg-white/[0.06] hover:text-[var(--ink-primary)]"
              : "pointer-events-none text-[var(--ink-muted)] opacity-30"
          }`}
        >
          <RotateCcw className="h-3 w-3" strokeWidth={1.7} aria-hidden="true" />
          <span className="hidden sm:inline">{t.resetParams}</span>
        </button>
      </div>
    );
  };

  const renderDetailsContent = () => (
    <div className="space-y-5">
      {/* Title (only in split right panel; mobile puts title in compact top header) */}
      {frontMetrics.isSplit ? (
        <h1
          id={headingId}
          className="text-[18px] leading-[1.35] font-medium tracking-[-0.015em] text-[var(--ink-primary)]"
        >
          {title}
        </h1>
      ) : null}

      {/* Card Design Notes */}
      {notes && notes.length > 0 ? (
        <section className="space-y-2.5">
          <div className="text-[11px] font-medium tracking-wide text-[var(--ink-muted)]">
            {t.detailNotes}
          </div>
          <ul className="space-y-2.5 text-[13px] leading-[1.65] text-[var(--ink-body)]">
            {notes.map((line, i) => (
              <li key={i} className="flex gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-[8.5px] h-[3.5px] w-[3.5px] shrink-0 rounded-full bg-white/35"
                />
                <span className="min-w-0 flex-1">{line}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-labelledby={headingId}
      className="look-dialog focus:outline-none"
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
              fadeOnlyMode && (!chromeVisible || phase === "closing") ? 0 : 1,
            transform:
              fadeOnlyMode && (!chromeVisible || phase === "closing")
                ? "scale(0.96)"
                : "scale(1)",
          }}
        >
          <div
            className="flip-card-inner relative h-full w-full"
            style={{
              transform: `rotateY(${flipped ? 180 : 0}deg)`,
              transition: flipTransition,
              willChange:
                phase === "flipping" || (phase === "closing" && closingFromBack)
                  ? "transform"
                  : "auto",
            }}
          >
            {/* ==================== FRONT FACE ==================== */}
            <div
              aria-hidden={flipped}
              className={`flip-face absolute inset-0 flex overflow-hidden rounded-[12px] ${
                frontMetrics.isSplit ? "flex-row" : "flex-col"
              }`}
              style={{
                pointerEvents: flipped ? "none" : "auto",
                backgroundColor: chromeVisible ? "var(--bg-surface)" : "transparent",
                borderWidth: "1px",
                borderStyle: "solid",
                borderColor: chromeVisible ? "var(--hairline-modal)" : "transparent",
                boxShadow: chromeVisible ? "0 24px 72px rgba(0, 0, 0, 0.52)" : "none",
                transition:
                  "background-color 180ms ease, border-color 180ms ease, box-shadow 220ms ease",
              }}
            >
              {/* Mobile Compact Header (< 768px only) */}
              {!frontMetrics.isSplit ? (
                <header
                  className="flex shrink-0 items-center justify-between gap-2 border-b px-3.5 transition-opacity duration-200"
                  style={{
                    height: `${frontMetrics.mobileHeaderH}px`,
                    borderColor: chromeVisible ? "rgba(255, 255, 255, 0.06)" : "transparent",
                    opacity: chromeVisible ? 1 : 0,
                    pointerEvents: chromeVisible && !flipped ? "auto" : "none",
                  }}
                >
                  <h1
                    id={headingId}
                    className="truncate text-[13.5px] font-medium text-[var(--ink-primary)]"
                  >
                    {title}
                  </h1>
                  <div className="flex shrink-0 items-center gap-1">
                    {renderActionCluster(false)}
                    <button
                      type="button"
                      onClick={triggerClose}
                      aria-label={t.close}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    >
                      <X className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
                    </button>
                  </div>
                </header>
              ) : null}

              {/* LEFT COLUMN (Desktop) / TOP STAGE (Mobile): 100% Flush Live Video + Optional Bottom Controls */}
              <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                <div
                  data-testid="front-media-stage"
                  className="relative min-h-0 flex-1 overflow-hidden bg-[var(--bg-void)]"
                  style={{
                    borderRadius: chromeVisible ? "0px" : "10px",
                    borderWidth: chromeVisible ? "0px" : "1px",
                    borderStyle: "solid",
                    borderColor: chromeVisible ? "transparent" : "var(--hairline-hover)",
                    transition: "border-radius 200ms ease, border-color 180ms ease",
                  }}
                >
                  <SpecimenPreview
                    specimen={specimen}
                    playing={isPlayingFrontMotion}
                    params={params}
                    resetOnPause={false}
                    large
                  />
                </div>

                {/* Conditional Parameter Strip directly beneath the video — omitted when specimen has no controls */}
                {renderControlsStrip()}
              </div>

              {/* RIGHT COLUMN (Desktop) / BOTTOM DRAWER (Mobile): Card Details Panel */}
              <aside
                data-testid="front-details-panel"
                className={`flex shrink-0 flex-col overflow-hidden bg-[var(--bg-surface)] transition-opacity duration-200 ${
                  frontMetrics.isSplit ? "border-l" : "border-t"
                }`}
                style={{
                  width: frontMetrics.isSplit ? `${frontMetrics.sideW}px` : "100%",
                  height: frontMetrics.isSplit ? "100%" : `${frontMetrics.mobileDetailsH}px`,
                  borderColor: chromeVisible ? "rgba(255, 255, 255, 0.06)" : "transparent",
                  opacity: chromeVisible ? 1 : 0,
                  pointerEvents: chromeVisible && !flipped ? "auto" : "none",
                }}
              >
                {/* Right Panel Top Action Row (Desktop Split) */}
                {frontMetrics.isSplit ? (
                  <header className="flex h-[48px] shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-5">
                    <div className="flex min-w-0 items-center gap-2 text-[11.5px]">
                      <span className="shrink-0 font-mono text-[var(--ink-muted)]">
                        {specimen.id}
                      </span>
                      <span aria-hidden="true" className="text-white/20">
                        /
                      </span>
                      <span className="truncate text-[var(--ink-secondary)]">
                        {categoryLabels}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {renderActionCluster(true)}
                      <span aria-hidden="true" className="mx-1 h-3.5 w-px bg-white/10" />
                      <button
                        type="button"
                        onClick={triggerClose}
                        aria-label={t.close}
                        title={t.close}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
                      >
                        <X className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
                      </button>
                    </div>
                  </header>
                ) : null}

                {/* Scrollable Card Details */}
                <div className="relative min-h-0 flex-1 overflow-hidden">
                  <div
                    ref={detailsScrollRef}
                    className="overlay-scroll-native h-full overflow-y-auto overscroll-contain px-5 py-5"
                  >
                    {renderDetailsContent()}
                  </div>
                  <OverlayScrollbar scrollRef={detailsScrollRef} insetY={8} />
                </div>

                {/* Bottom Restrained Flip Trigger — ONLY when specimen has SKILL.md */}
                {hasSkill ? (
                  <div className="shrink-0 border-t border-white/[0.06] px-5 py-3.5">
                    <button
                      type="button"
                      onClick={handleToggleFlip}
                      className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-[8px] border border-white/[0.13] bg-white/[0.03] px-3.5 text-[12.5px] font-medium text-[var(--ink-body)] transition-colors hover:border-white/[0.26] hover:bg-white/[0.07] hover:text-[var(--ink-primary)]"
                    >
                      <FlipHorizontal2 className="h-[14px] w-[14px]" strokeWidth={1.65} aria-hidden="true" />
                      <span>{t.flipToSkillFull}</span>
                    </button>
                  </div>
                ) : null}
              </aside>
            </div>

            {/* ==================== BACK FACE: Independent Scrollable Editorial SKILL.md ==================== */}
            {hasSkill && specimen.skillMd ? (
              <div
                aria-hidden={!flipped}
                className="flip-face flip-face-back absolute inset-0 flex flex-col overflow-hidden rounded-[14px] border border-[var(--hairline-modal)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-[0_24px_72px_rgba(0,0,0,0.56)]"
                style={{
                  pointerEvents: flipped ? "auto" : "none",
                }}
              >
                {/* Back Sticky Top Bar */}
                <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] px-5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleToggleFlip}
                      className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[6px] border border-white/[0.13] bg-white/[0.03] px-2.5 text-[12px] font-medium text-[var(--ink-body)] transition-colors hover:border-white/[0.26] hover:bg-white/[0.07] hover:text-[var(--ink-primary)]"
                    >
                      <FlipHorizontal2 className="h-[13px] w-[13px]" strokeWidth={1.65} aria-hidden="true" />
                      <span>{t.flipToFront}</span>
                    </button>
                    <span className="hidden truncate font-mono text-[11px] text-[var(--ink-muted)] sm:inline">
                      {specimen.id}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    {renderActionCluster(true)}
                    <span aria-hidden="true" className="mx-1 h-3.5 w-px bg-white/10" />
                    <button
                      type="button"
                      onClick={triggerClose}
                      aria-label={t.close}
                      title={t.close}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
                    >
                      <X className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
                    </button>
                  </div>
                </header>

                {/* Back Editorial Title + Primary Copy SKILL.md Action */}
                <div className="shrink-0 border-b border-white/[0.06] px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="min-w-0 flex-1 text-[18px] leading-[1.35] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                      {title}
                    </h2>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(specimen.skillMd!, () => {
                          setCopiedSkill(true);
                          window.setTimeout(() => setCopiedSkill(false), 1800);
                        })
                      }
                      className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-[7px] bg-[var(--ink-primary)] px-3.5 text-[12.5px] font-medium text-black transition-opacity hover:opacity-90"
                    >
                      {copiedSkill ? (
                        <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span>{copiedSkill ? t.copiedSkill : t.copySkill}</span>
                    </button>
                  </div>
                </div>

                {/* Back Independent Scrollable Document Pane */}
                <div className="relative min-h-0 flex-1 overflow-hidden">
                  <div
                    ref={backScrollRef}
                    className="overlay-scroll-native h-full overflow-y-auto overscroll-contain px-6 pt-5 pb-10"
                  >
                    <EditorialSkillReader markdown={specimen.skillMd} />
                  </div>
                  <OverlayScrollbar scrollRef={backScrollRef} insetY={8} />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
