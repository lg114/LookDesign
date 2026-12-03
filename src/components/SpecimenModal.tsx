"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Heart,
  RotateCcw,
  X,
} from "lucide-react";
import {
  getCachedSpecimenDocs,
  hasAlignFirstProtocol,
  loadSpecimenDocs,
  type Specimen,
  type SpecimenControl,
  type SpecimenDocs,
} from "@/data/specimens";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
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

type AnimPhase = "idle" | "entering" | "open" | "closing";
type StageView = "demo" | "skill";

const MOBILE_HEADER_H = 52;
const DESKTOP_TOP_HUD_RESERVE = 64;

interface StageLayoutMetrics {
  isMobile: boolean;
  /** Fixed outer window rect shared identically between Demo and Skill views */
  stageRect: ModalRect;
  /** Width of the right SKILL.md panel inside stageRect when activeView === "skill" */
  skillPaneW: number;
  dockLeft: number;
  dockTop: number;
  dockWidth: number;
}

/**
 * Computes geometry so the overall modal window size stays completely constant across Demo <-> Skill:
 * - Desktop (>= 768px): Spacious centered frame. Demo uses 100% width for live interaction +
 *   floating parameter dock below; Skill splits the same frame into Left looping video + Right SKILL.md.
 * - Mobile (< 768px): 100vw x 100vh full-screen frame in both Demo and Skill views.
 */
function computeStageMetrics(
  vw: number,
  vh: number,
  hasControls: boolean
): StageLayoutMetrics {
  const isMobile = vw < 768;

  if (isMobile) {
    return {
      isMobile: true,
      stageRect: { left: 0, top: 0, width: vw, height: vh },
      skillPaneW: vw,
      dockLeft: 0,
      dockTop: 0,
      dockWidth: vw,
    };
  }

  const bottomReserve = hasControls ? 96 : 32;
  const availH = Math.max(360, vh - DESKTOP_TOP_HUD_RESERVE - bottomReserve);
  const stageW = Math.round(Math.min(vw * 0.92, 1280));
  const stageH = Math.round(Math.min(availH, 1020));

  const stageLeft = Math.round((vw - stageW) / 2);
  const stageTop = Math.round(DESKTOP_TOP_HUD_RESERVE + (availH - stageH) / 2);

  // Inside Skill split view: Left ~45% looping demo video | Right ~55% SKILL.md document
  const skillPaneW = Math.round(Math.max(440, Math.min(680, stageW * 0.55)));

  const dockWidth = Math.round(Math.min(stageW, vw * 0.88, 760));
  const dockLeft = Math.round((vw - dockWidth) / 2);
  const dockTop = Math.min(vh - 72, stageTop + stageH + 14);

  return {
    isMobile: false,
    stageRect: { left: stageLeft, top: stageTop, width: stageW, height: stageH },
    skillPaneW,
    dockLeft,
    dockTop,
    dockWidth,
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

/** Renders inline **bold** and `code` spans cleanly (supports `code` nested inside **bold**) */
function renderCodeSpans(text: string, keyPrefix: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          className="rounded bg-white/[0.08] px-1.5 py-[1px] font-mono text-[11.5px] font-normal text-[var(--ink-primary)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${idx}`}>{part}</React.Fragment>;
  });
}

function renderHighlightItem(text: string, keyPrefix: string): React.ReactNode {
  const match = text.match(/^([^:`：]{2,22}[：:])\s*(.*)$/);
  if (!match) return renderCodeSpans(text, keyPrefix);
  return (
    <>
      <strong className="font-medium text-[var(--ink-primary)]">{match[1]}</strong>
      {match[1].endsWith(":") ? " " : ""}
      {renderCodeSpans(match[2], keyPrefix)}
    </>
  );
}

function renderInlineCode(text: string): React.ReactNode {
  const boldParts = text.split(/(\*\*[^*]+\*\*)/g);
  return boldParts.map((bp, bIdx) => {
    if (bp.startsWith("**") && bp.endsWith("**")) {
      return (
        <strong key={`b-${bIdx}`} className="font-medium text-[var(--ink-primary)]">
          {renderCodeSpans(bp.slice(2, -2), `b-${bIdx}`)}
        </strong>
      );
    }
    return <React.Fragment key={`t-${bIdx}`}>{renderCodeSpans(bp, `t-${bIdx}`)}</React.Fragment>;
  });
}

/** Clean editorial reader for SKILL.md — zero divider lines, generous vertical rhythm */
function EditorialSkillReader({ markdown }: { markdown: string }) {
  const blocks: React.ReactNode[] = [];
  const lines = markdown.split("\n");
  let idx = 0;

  while (idx < lines.length) {
    const raw = lines[idx];
    const trimmed = raw.trim();

    if (!trimmed) {
      idx += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      const startIdx = idx;
      idx += 1;
      while (idx < lines.length && !lines[idx].trim().startsWith("```")) {
        codeLines.push(lines[idx]);
        idx += 1;
      }
      if (idx < lines.length) idx += 1;

      blocks.push(
        <div
          key={`code-${startIdx}`}
          className="my-3.5 overflow-hidden rounded-[8px] bg-black/35"
        >
          {lang ? (
            <div className="px-4 pt-3 pb-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
              {lang}
            </div>
          ) : null}
          <pre className="dark-scroller overflow-x-auto px-4 py-3 font-mono text-[12px] leading-[1.65] text-[var(--ink-primary)]">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>
      );
      continue;
    }

    if (trimmed.startsWith("# ")) {
      blocks.push(
        <div
          key={idx}
          className="pt-1 text-[15.5px] font-medium tracking-[-0.01em] text-[var(--ink-primary)]"
        >
          {trimmed.slice(2)}
        </div>
      );
      idx += 1;
      continue;
    }

    if (trimmed.startsWith("## ")) {
      blocks.push(
        <div
          key={idx}
          className="mt-6 text-[13px] font-medium tracking-[0.01em] text-[var(--ink-primary)] first:mt-0"
        >
          {trimmed.slice(3)}
        </div>
      );
      idx += 1;
      continue;
    }

    if (trimmed.startsWith("- ")) {
      blocks.push(
        <div key={idx} className="flex gap-2.5">
          <span
            aria-hidden="true"
            className="mt-[9.5px] h-[3.5px] w-[3.5px] shrink-0 rounded-full bg-white/35"
          />
          <span className="min-w-0 flex-1">{renderInlineCode(trimmed.slice(2))}</span>
        </div>
      );
      idx += 1;
      continue;
    }

    blocks.push(<p key={idx}>{renderInlineCode(trimmed)}</p>);
    idx += 1;
  }

  return (
    <div className="space-y-2.5 text-[12.5px] leading-[1.65] text-[var(--ink-secondary)]">
      {blocks}
    </div>
  );
}

/** Structured preview for Agent prompts — highlights numbered phases (e.g. "0. Start from what exists") while keeping raw copy verbatim */
function PromptPreview({ prompt }: { prompt: string }) {
  const lines = prompt.split("\n");
  const blocks: React.ReactNode[] = [];

  lines.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (!trimmed) return;

    if (/^\d+\.\s+/.test(trimmed)) {
      const isPhaseZero = trimmed.startsWith("0.");
      blocks.push(
        <div
          key={idx}
          className={`pt-2.5 text-[12.5px] font-medium first:pt-0 ${
            isPhaseZero ? "text-[var(--ink-primary)]" : "text-[var(--ink-body)]"
          }`}
        >
          {trimmed}
        </div>
      );
      return;
    }

    if (trimmed.startsWith("- ")) {
      blocks.push(
        <div key={idx} className="flex gap-2">
          <span
            aria-hidden="true"
            className="mt-[8.5px] h-[3px] w-[3px] shrink-0 rounded-full bg-white/30"
          />
          <span className="min-w-0 flex-1">{trimmed.slice(2)}</span>
        </div>
      );
      return;
    }

    blocks.push(<p key={idx}>{trimmed}</p>);
  });

  return (
    <div className="space-y-1.5 text-[12.5px] leading-[1.65] text-[var(--ink-secondary)] select-text">
      {blocks}
    </div>
  );
}

/** Unified archival document card shared by PROMPT and SKILL.md inside the Skill drawer */
function SkillDocCard({
  label,
  badge,
  summary,
  summaryTone = "body",
  steps,
  testId,
  copyBtnTestId,
  expandBtnTestId,
  copied,
  expanded,
  copyLabel,
  copiedLabel,
  expandLabel,
  collapseLabel,
  onCopy,
  onToggleExpand,
  children,
}: {
  label: string;
  badge?: string;
  summary?: string;
  summaryTone?: "body" | "muted";
  steps?: readonly string[];
  testId: string;
  copyBtnTestId: string;
  expandBtnTestId: string;
  copied: boolean;
  expanded: boolean;
  copyLabel: string;
  copiedLabel: string;
  expandLabel: string;
  collapseLabel: string;
  onCopy: () => void;
  onToggleExpand: () => void;
  children: React.ReactNode;
}) {
  return (
    <section
      data-testid={testId}
      className="rounded-[12px] bg-white/[0.04] p-4"
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-[var(--ink-muted)]">
            {label}
          </span>
          {badge ? (
            <span
              data-testid="prompt-align-badge"
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-cobalt)]/[0.12] px-2 py-[2px] text-[11px] font-medium text-[var(--ink-body)]"
            >
              <span
                aria-hidden="true"
                className="h-[5px] w-[5px] shrink-0 rounded-full bg-[var(--accent-cobalt)]"
              />
              <span>{badge}</span>
            </span>
          ) : null}
        </div>
        <button
          type="button"
          data-testid={copyBtnTestId}
          onClick={onCopy}
          className="inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-white/[0.08] px-2.5 text-[12px] font-medium text-[var(--ink-primary)] transition-[background-color,transform] duration-150 ease-out hover:bg-white/[0.14] enabled:active:scale-[0.96]"
        >
          {copied ? (
            <Check
              className="h-3.5 w-3.5 text-[var(--state-copied)]"
              strokeWidth={2}
              aria-hidden="true"
            />
          ) : (
            <Copy
              className="h-3.5 w-3.5 text-[var(--ink-secondary)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}
          <span>{copied ? copiedLabel : copyLabel}</span>
        </button>
      </div>
      {summary || (steps && steps.length > 0) ? (
        <div
          data-testid={steps && steps.length > 0 ? "prompt-align-protocol" : undefined}
          className="mb-3.5 space-y-2"
        >
          {summary ? (
            <p
              className={`text-[12.5px] leading-[1.58] ${
                summaryTone === "muted"
                  ? "text-[var(--ink-muted)]"
                  : "text-[var(--ink-body)]"
              }`}
            >
              {summary}
            </p>
          ) : null}
          {steps && steps.length > 0 ? (
            <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[var(--ink-secondary)]">
              {steps.map((step, idx) => (
                <li key={step} className="inline-flex items-center gap-1.5">
                  {idx > 0 ? (
                    <span aria-hidden="true" className="text-white/25">
                      →
                    </span>
                  ) : null}
                  <span className="font-mono text-[10.5px] tabular-nums text-[var(--accent-cobalt)]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}
      <div
        className={expanded ? "relative" : "relative max-h-[86px] overflow-hidden"}
        style={
          expanded
            ? undefined
            : {
                maskImage: "linear-gradient(to bottom, black 42%, transparent 100%)",
                WebkitMaskImage:
                  "linear-gradient(to bottom, black 42%, transparent 100%)",
              }
        }
      >
        {children}
      </div>
      <button
        type="button"
        data-testid={expandBtnTestId}
        aria-expanded={expanded}
        onClick={onToggleExpand}
        className="mt-2.5 inline-flex items-center gap-1 font-sans text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
      >
        <span>{expanded ? collapseLabel : expandLabel}</span>
        {expanded ? (
          <ChevronUp className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>
    </section>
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
  const topHudRef = useRef<HTMLElement | null>(null);
  const bottomHudRef = useRef<HTMLDivElement | null>(null);
  const skillScrollRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const closingRef = useRef(false);

  const [phase, setPhase] = useState<AnimPhase>("idle");
  const [boxRect, setBoxRect] = useState<ModalRect | null>(null);
  const [chromeVisible, setChromeVisible] = useState(false);
  const [activeView, setActiveView] = useState<StageView>("demo");
  const [fadeOnlyMode, setFadeOnlyMode] = useState(false);
  const [metrics, setMetrics] = useState<StageLayoutMetrics>({
    isMobile: false,
    stageRect: { left: 140, top: 76, width: 1160, height: 712 },
    skillPaneW: 638,
    dockLeft: 340,
    dockTop: 808,
    dockWidth: 760,
  });

  const [params, setParams] = useState<Record<string, number>>({});
  const [loadedDocs, setLoadedDocs] = useState<SpecimenDocs | null>(null);
  const [copiedSkill, setCopiedSkill] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [promptExpanded, setPromptExpanded] = useState(false);
  const [skillExpanded, setSkillExpanded] = useState(false);

  const t = MESSAGES[locale];
  const reducedMotion = usePrefersReducedMotion();
  const controls = specimen?.controls;
  const hasControls = Boolean(controls && controls.length > 0);
  const resolvedPrompt = loadedDocs?.prompt ?? specimen?.prompt;
  const resolvedSkillMd = loadedDocs?.skillMd ?? specimen?.skillMd;
  const hasPrompt = Boolean(resolvedPrompt);
  const hasAlignProtocol = specimen ? hasAlignFirstProtocol(specimen, loadedDocs) : false;
  const hasSkill = Boolean(specimen?.hasDocs || resolvedSkillMd || resolvedPrompt);
  const isSkillView = activeView === "skill";

  // Lazy-load the specimen's Prompt / SKILL.md chunk as soon as the stage opens
  // so the homepage stays slim while switching Demo -> Skill remains instant.
  useEffect(() => {
    if (!specimen) {
      setLoadedDocs(null);
      return;
    }
    const cached = getCachedSpecimenDocs(specimen.visualId);
    setLoadedDocs(cached);
    if (cached || (!specimen.hasDocs && !specimen.prompt && !specimen.skillMd)) {
      return;
    }

    let cancelled = false;
    loadSpecimenDocs(specimen)
      .then((docs) => {
        if (!cancelled) setLoadedDocs(docs);
      })
      .catch(() => {
        // Ignore transient chunk load errors; inline fallback (if any) still renders
      });

    return () => {
      cancelled = true;
    };
  }, [specimen]);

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

  // Recompute fixed window geometry on resize while open
  useEffect(() => {
    if (!specimen) return;
    const handleResize = () => {
      const next = computeStageMetrics(window.innerWidth, window.innerHeight, hasControls);
      setMetrics(next);
      if (phase === "open") {
        setBoxRect(next.stageRect);
      }
    };
    window.addEventListener("resize", handleResize, { passive: true });
    return () => window.removeEventListener("resize", handleResize);
  }, [specimen, hasControls, phase]);

  // Open orchestration: Translate & expand smoothly to center -> settle -> start live motion
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!specimen || !dialog) return;

    clearTimers();
    closingRef.current = false;
    setCopiedSkill(false);
    setCopiedPrompt(false);
    setPromptExpanded(false);
    setSkillExpanded(false);
    setActiveView("demo");
    setParams(buildDefaultParams(specimen.controls));

    const next = computeStageMetrics(
      window.innerWidth,
      window.innerHeight,
      Boolean(specimen.controls && specimen.controls.length > 0)
    );
    setMetrics(next);

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!dialog.open) {
      dialog.showModal();
      dialog.focus({ preventScroll: true });
    }

    if (prefersReduced || !sourceRect) {
      setFadeOnlyMode(true);
      setBoxRect(next.stageRect);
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
    setBoxRect(sourceRect);
    setChromeVisible(false);
    setPhase("entering");

    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setBoxRect(next.stageRect);
      });
    });

    const tChrome = window.setTimeout(() => {
      setChromeVisible(true);
    }, 170);

    // Start live motion strictly after expand settles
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

  // Switch between Demo (100% interactive) and Skill (left looping demo + right SKILL.md) inside fixed window
  const handleSelectView = useCallback(
    (target: StageView) => {
      if (!specimen || !hasSkill || closingRef.current || target === activeView) return;
      setActiveView(target);
      if (target === "skill" && skillScrollRef.current) {
        skillScrollRef.current.scrollTop = 0;
      }
    },
    [specimen, hasSkill, activeView]
  );

  // Reverse shrink close back to origin card on bench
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

    setActiveView("demo");
    setPhase("closing");

    const raf = requestAnimationFrame(() => {
      setBoxRect(liveOrigin);
    });

    const tDone = window.setTimeout(() => {
      cancelAnimationFrame(raf);
      if (dialog.open) dialog.close();
      setPhase("idle");
      onRequestClose();
    }, 280);

    timersRef.current.push(tDone);
  }, [specimen, fadeOnlyMode, getLiveOriginRect, clearTimers, onRequestClose]);

  // Intercept native Esc / cancel + feature-detected light-dismiss fallback for browsers without closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (e: Event) => {
      e.preventDefault();
      triggerClose();
    };

    dialog.addEventListener("cancel", handleCancel);

    if ("closedBy" in HTMLDialogElement.prototype) {
      return () => {
        dialog.removeEventListener("cancel", handleCancel);
      };
    }

    const isInsideRect = (x: number, y: number, el: HTMLElement | null) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };

    const isOutsideInteractiveUI = (e: PointerEvent) => {
      const x = e.clientX;
      const y = e.clientY;
      if (isInsideRect(x, y, shellRef.current)) return false;
      if (isInsideRect(x, y, topHudRef.current)) return false;
      if (isInsideRect(x, y, bottomHudRef.current)) return false;
      return true;
    };

    let pressedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutsideInteractiveUI(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutsideInteractiveUI(e)) {
        triggerClose();
      }
      pressedOutside = false;
    };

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
        className="look-dialog look-dialog-stage"
        {...({ closedby: "any" } as Record<string, string>)}
      />
    );
  }

  const title = locale === "zh-CN" ? specimen.titleZh : specimen.titleEn;
  const intro = locale === "zh-CN" ? specimen.introZh : specimen.introEn;
  const highlights = locale === "zh-CN" ? specimen.designNotesZh : specimen.designNotesEn;
  const isStageSettled = phase === "open";
  const headingId = `specimen-modal-title-${specimen.id}`;

  const shellTransition =
    phase === "entering"
      ? fadeOnlyMode
        ? "opacity 200ms ease, transform 200ms cubic-bezier(0.22,1,0.36,1)"
        : "left 340ms cubic-bezier(0.22,1,0.36,1), top 340ms cubic-bezier(0.22,1,0.36,1), width 340ms cubic-bezier(0.22,1,0.36,1), height 340ms cubic-bezier(0.22,1,0.36,1)"
      : phase === "closing"
        ? fadeOnlyMode
          ? "opacity 170ms ease, transform 170ms ease"
          : "left 260ms cubic-bezier(0.32,0,0.2,1), top 260ms cubic-bezier(0.32,0,0.2,1), width 260ms cubic-bezier(0.32,0,0.2,1), height 260ms cubic-bezier(0.32,0,0.2,1), opacity 220ms ease"
        : "none";

  const renderControlsContent = (compactMobile: boolean) => {
    if (!hasControls || !controls) return null;
    return (
      <div
        className={
          compactMobile
            ? "flex flex-wrap items-center gap-x-4 gap-y-2.5"
            : "flex items-center gap-6"
        }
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
              className={`flex min-w-0 flex-col justify-center gap-1.5 ${
                compactMobile ? "w-[calc(50%-10px)]" : "flex-1"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11.5px] leading-none">
                <label
                  htmlFor={inputId}
                  className="truncate font-medium text-[var(--ink-secondary)]"
                >
                  {label}
                </label>
                <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-[var(--ink-primary)]">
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
                <div className="h-[2.5px] w-full overflow-hidden rounded-full bg-[rgba(247,246,243,0.22)]">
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
              ? "text-[var(--ink-secondary)] opacity-100 hover:bg-white/[0.08] hover:text-[var(--ink-primary)]"
              : "pointer-events-none text-[var(--ink-muted)] opacity-30"
          }`}
        >
          <RotateCcw className="h-3 w-3" strokeWidth={1.7} aria-hidden="true" />
          <span>{t.resetParams}</span>
        </button>
      </div>
    );
  };

  const renderModeToggleAndActions = () => (
    <>
      <h1
        id={headingId}
        className="min-w-0 truncate text-[15px] font-medium tracking-[-0.01em] text-[var(--ink-primary)]"
      >
        {title}
      </h1>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleLike}
          aria-label={t.likesLabel}
          aria-pressed={isLiked}
          title={t.likesLabel}
          className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-[color,transform] duration-150 ease-out enabled:active:scale-[0.96] ${
            isLiked
              ? "text-[var(--state-liked)]"
              : "text-[var(--ink-muted)] hover:text-[var(--state-liked)]"
          }`}
        >
          <Heart
            className="h-[15.5px] w-[15.5px]"
            strokeWidth={1.7}
            fill={isLiked ? "currentColor" : "none"}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={onToggleSave}
          aria-label={t.save}
          aria-pressed={isSaved}
          title={isSaved ? t.saved : t.save}
          className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-[color,transform] duration-150 ease-out enabled:active:scale-[0.96] ${
            isSaved
              ? "text-[var(--accent-cobalt)]"
              : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          }`}
        >
          <Bookmark
            className="h-[15.5px] w-[15.5px]"
            strokeWidth={1.7}
            fill={isSaved ? "currentColor" : "none"}
            aria-hidden="true"
          />
        </button>

        {/* Smooth Sliding Segmented Switch: [ Demo | Skill ] */}
        {hasSkill ? (
          <div
            role="group"
            aria-label={t.viewModeLabel}
            className="relative ml-1 grid grid-cols-2 items-center rounded-full border border-white/[0.11] bg-[var(--bg-surface)]/90 p-0.5 backdrop-blur-md"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-white/[0.14] transition-transform duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{
                transform: isSkillView ? "translateX(100%)" : "translateX(0%)",
              }}
            />
            <button
              type="button"
              onClick={() => handleSelectView("demo")}
              aria-pressed={!isSkillView}
              className={`relative z-10 w-[56px] rounded-full py-1 text-center text-[12px] font-medium transition-colors duration-150 ${
                !isSkillView
                  ? "text-[var(--ink-primary)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-body)]"
              }`}
            >
              {t.viewDemo}
            </button>
            <button
              type="button"
              onClick={() => handleSelectView("skill")}
              aria-pressed={isSkillView}
              className={`relative z-10 w-[56px] rounded-full py-1 text-center text-[12px] font-medium transition-colors duration-150 ${
                isSkillView
                  ? "text-[var(--ink-primary)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-body)]"
              }`}
            >
              {t.viewSkill}
            </button>
          </div>
        ) : null}

        <button
          type="button"
          onClick={triggerClose}
          aria-label={t.close}
          title={t.close}
          className="ml-0.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ink-primary)]"
        >
          <X className="h-[16px] w-[16px]" strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>
    </>
  );

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-labelledby={headingId}
      className="look-dialog look-dialog-stage focus:outline-none"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      {boxRect ? (
        <>
          {/* Centralized polite live region inside active modal (never inside inert DOM) */}
          <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
            {copiedPrompt ? t.copiedPrompt : copiedSkill ? t.copiedSkill : ""}
          </span>

          {/* ==================== DESKTOP FLOATING TOP HUD (CONSTANT WIDTH MATCHING STAGE) ==================== */}
          {!metrics.isMobile ? (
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
              {renderModeToggleAndActions()}
            </header>
          ) : null}

          {/* ==================== CONSTANT-SIZE STAGE SHELL ==================== */}
          <div
            ref={shellRef}
            data-testid="specimen-stage-shell"
            className={`fixed z-50 flex flex-col overflow-hidden ${
              metrics.isMobile ? "rounded-none" : "rounded-[16px]"
            }`}
            style={{
              left: `${boxRect.left}px`,
              top: `${boxRect.top}px`,
              width: `${boxRect.width}px`,
              height: `${boxRect.height}px`,
              transition: shellTransition,
              backgroundColor: "var(--bg-void)",
              borderWidth: metrics.isMobile ? "0px" : "1px",
              borderStyle: "solid",
              borderColor: metrics.isMobile
                ? "transparent"
                : chromeVisible
                  ? "var(--hairline-modal)"
                  : "var(--hairline-hover)",
              boxShadow:
                !metrics.isMobile && chromeVisible
                  ? "0 32px 96px rgba(0, 0, 0, 0.68)"
                  : "none",
              opacity:
                fadeOnlyMode && (!chromeVisible || phase === "closing") ? 0 : 1,
              transform:
                fadeOnlyMode && !reducedMotion && (!chromeVisible || phase === "closing")
                  ? "scale(0.98)"
                  : "scale(1)",
            }}
          >
            {/* Mobile Sticky Top Header (< 768px only) */}
            {metrics.isMobile ? (
              <header
                className="relative z-20 flex shrink-0 items-center justify-between gap-2 bg-[var(--bg-void)] px-4 transition-opacity duration-200"
                style={{
                  height: `${MOBILE_HEADER_H}px`,
                  opacity: chromeVisible ? 1 : 0,
                  pointerEvents: chromeVisible ? "auto" : "none",
                }}
              >
                {renderModeToggleAndActions()}
              </header>
            ) : null}

            {/* Stage Body:
                - Desktop: Left (Interactive Demo -> Looping Video in Skill mode) | Right (0px -> SKILL.md drawer)
                - Mobile:  Top  (Interactive Full -> Looping Video strip in Skill mode) / Bottom (Controls or SKILL.md) */}
            <div
              className={`flex min-h-0 flex-1 overflow-hidden ${
                metrics.isMobile ? "flex-col" : "flex-row"
              }`}
            >
              {/* LEFT (Desktop) / TOP (Mobile): Interactive Playground in Demo mode -> Looping Video Preview in Skill mode */}
              <div
                data-testid="front-media-stage"
                className={`relative overflow-hidden bg-[var(--bg-void)] ${
                  metrics.isMobile
                    ? "w-full transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                    : "h-full min-w-0 flex-1"
                }`}
                style={
                  metrics.isMobile
                    ? isSkillView
                      ? { height: "clamp(190px, 28vh, 240px)", flex: "0 0 auto" }
                      : { flex: "1 1 0%" }
                    : undefined
                }
              >
                <SpecimenPreview
                  specimen={specimen}
                  locale={locale}
                  playing={isStageSettled && !reducedMotion}
                  interactive={!isSkillView}
                  params={params}
                  large={!metrics.isMobile || !isSkillView}
                />
              </div>

              {/* Mobile Inline Parameter Bar (Demo mode only) */}
              {metrics.isMobile && hasControls && !isSkillView ? (
                <div
                  data-testid="mobile-controls-bar"
                  className="shrink-0 bg-[var(--bg-void)] px-4 py-3.5 transition-opacity duration-200"
                  style={{
                    opacity: chromeVisible ? 1 : 0,
                    pointerEvents: chromeVisible ? "auto" : "none",
                  }}
                >
                  {renderControlsContent(true)}
                </div>
              ) : null}

              {/* RIGHT (Desktop Drawer) / BOTTOM (Mobile Scroll) SKILL + PROMPT PANEL */}
              {hasSkill ? (
                <aside
                  aria-hidden={!isSkillView}
                  inert={!isSkillView}
                  data-testid="back-skill-face"
                  className={`relative shrink-0 overflow-hidden bg-[var(--bg-void)] text-[var(--ink-primary)] ${
                    metrics.isMobile
                      ? "flex flex-col transition-[flex-grow,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                      : "h-full transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                  }`}
                  style={
                    metrics.isMobile
                      ? isSkillView
                        ? { flex: "1 1 0%", opacity: 1 }
                        : { height: "0px", flex: "0 0 0px", opacity: 0, pointerEvents: "none" }
                      : { width: isSkillView ? `${metrics.skillPaneW}px` : "0px" }
                  }
                >
                  {/* Fixed-width inner wrapper prevents line re-wrap/squish while width animates */}
                  <div
                    className="flex h-full flex-col transition-opacity duration-200"
                    style={{
                      width: metrics.isMobile ? "100%" : `${metrics.skillPaneW}px`,
                      opacity: isSkillView ? 1 : 0,
                      pointerEvents: isSkillView ? "auto" : "none",
                    }}
                  >
                    <div className="flex shrink-0 items-center px-6 pt-5 pb-3 md:px-7 md:pt-6">
                      <h2 className="min-w-0 flex-1 text-[17px] leading-[1.35] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                        {title}
                      </h2>
                    </div>

                    <div className="relative min-h-0 flex-1 overflow-hidden">
                      <div
                        ref={skillScrollRef}
                        className="overlay-scroll-native h-full overflow-y-auto overscroll-contain scroll-pt-4 px-6 pt-1 pb-10 md:px-7"
                      >
                        {intro || (highlights && highlights.length > 0) ? (
                          <section className="mb-7">
                            {intro ? (
                              <p
                                data-testid="skill-intro"
                                className="text-[15px] leading-[1.68] text-[var(--ink-primary)]"
                              >
                                {renderCodeSpans(intro, "skill-intro")}
                              </p>
                            ) : null}

                            {highlights && highlights.length > 0 ? (
                              <ul
                                data-testid="skill-highlights"
                                className="mt-3.5 space-y-2"
                              >
                                {highlights.map((item, idx) => (
                                  <li
                                    key={idx}
                                    className="flex items-start gap-2.5 text-[13px] leading-[1.6] text-[var(--ink-body)]"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className="mt-[8.5px] h-[3.5px] w-[3.5px] shrink-0 rounded-full bg-white/35"
                                    />
                                    <span className="min-w-0 flex-1">
                                      {renderHighlightItem(item, `highlight-${idx}`)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </section>
                        ) : null}

                        <h3
                          data-testid="skill-export-heading"
                          className="mb-3 font-sans text-[13.5px] font-medium tracking-[-0.01em] text-[var(--ink-primary)]"
                        >
                          {t.exportForAiLabel}
                        </h3>

                        <div className="space-y-4">
                          {hasPrompt && resolvedPrompt ? (
                            <SkillDocCard
                              label="PROMPT"
                              badge={hasAlignProtocol ? t.promptAlignBadge : undefined}
                              summary={hasAlignProtocol ? t.promptAlignSummary : undefined}
                              steps={hasAlignProtocol ? t.promptAlignSteps : undefined}
                              testId="skill-prompt-block"
                              copyBtnTestId="copy-prompt-btn"
                              expandBtnTestId="expand-prompt-btn"
                              copied={copiedPrompt}
                              expanded={promptExpanded}
                              copyLabel={t.copyPrompt}
                              copiedLabel={t.copiedPrompt}
                              expandLabel={t.expandDoc}
                              collapseLabel={t.collapseDoc}
                              onCopy={() =>
                                copyText(resolvedPrompt, () => {
                                  setCopiedPrompt(true);
                                  window.setTimeout(() => setCopiedPrompt(false), 1800);
                                })
                              }
                              onToggleExpand={() => setPromptExpanded((prev) => !prev)}
                            >
                              <PromptPreview prompt={resolvedPrompt} />
                            </SkillDocCard>
                          ) : null}

                          {resolvedSkillMd ? (
                            <SkillDocCard
                              label="SKILL.md"
                              summary={t.skillMdSummary}
                              summaryTone="muted"
                              testId="skill-md-section"
                              copyBtnTestId="copy-skill-btn"
                              expandBtnTestId="expand-skill-btn"
                              copied={copiedSkill}
                              expanded={skillExpanded}
                              copyLabel={t.copySkill}
                              copiedLabel={t.copiedSkill}
                              expandLabel={t.expandDoc}
                              collapseLabel={t.collapseDoc}
                              onCopy={() =>
                                copyText(resolvedSkillMd, () => {
                                  setCopiedSkill(true);
                                  window.setTimeout(() => setCopiedSkill(false), 1800);
                                })
                              }
                              onToggleExpand={() => setSkillExpanded((prev) => !prev)}
                            >
                              <EditorialSkillReader markdown={resolvedSkillMd} />
                            </SkillDocCard>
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

          {/* ==================== DESKTOP FLOATING BOTTOM PARAMETER DOCK (DEMO MODE ONLY) ==================== */}
          {!metrics.isMobile && hasControls ? (
            <div
              ref={bottomHudRef}
              data-testid="front-controls-bar"
              /* Hidden while Skill view / chrome choreography: keep the whole dock out of the
                 focus order & a11y tree instead of leaving invisible but tabbable sliders behind. */
              inert={!chromeVisible || isSkillView}
              className="fixed z-[60] rounded-[14px] border border-white/[0.11] bg-[var(--bg-surface)]/92 px-5 py-3 shadow-[0_18px_48px_rgba(0,0,0,0.6)] backdrop-blur-md transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-opacity"
              style={{
                left: `${metrics.dockLeft}px`,
                top: `${metrics.dockTop}px`,
                width: `${metrics.dockWidth}px`,
                opacity: chromeVisible && !isSkillView ? 1 : 0,
                transform:
                  reducedMotion || (chromeVisible && !isSkillView)
                    ? "translateY(0)"
                    : "translateY(8px)",
                pointerEvents: chromeVisible && !isSkillView ? "auto" : "none",
              }}
            >
              {renderControlsContent(false)}
            </div>
          ) : null}
        </>
      ) : null}
    </dialog>
  );
}
