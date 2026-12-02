"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { Specimen, SpecimenControl } from "@/data/specimens";
import { MESSAGES, type Locale } from "@/lib/i18n";
import { SpecimenPreview } from "@/components/SpecimenPreview";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";
import { MorphLabel } from "@/components/MorphLabel";
import { readReducedMotion, usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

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
  /** Height of the site header, which stays interactive above this overlay. */
  headerHeight: number;
  onRegisterClose: (close: (() => void) | null) => void;
  onRequestClose: () => void;
}

type Phase = "idle" | "entering" | "open" | "closing";
type Face = "front" | "back";
type MotionKind = "none" | "travel" | "flip" | "return" | "fade";

const QUIET_FLIP_BUTTON =
  "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/[0.18] bg-white/[0.06] px-4 text-[13px] font-medium text-[var(--ink-primary)] transition-[background-color,border-color,transform] duration-150 hover:border-white/30 hover:bg-white/[0.12] active:scale-[0.98] active:bg-white/[0.16] md:min-h-9";

const TRAVEL_MS = 340;
const FLIP_MS = 440;
const RETURN_MS = 280;
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_IN = "cubic-bezier(0.32, 0, 0.2, 1)";

function computeFrontRect(
  vw: number,
  vh: number,
  aspect: number,
  hasControls: boolean,
  headerH: number
): ModalRect {
  const isMobile = vw < 768;
  const side = isMobile ? 16 : 80;
  const topGap = isMobile ? 14 : 28;
  const bottomGap = isMobile ? 16 : 32;
  const dockH = hasControls ? (isMobile ? 156 : 86) : 0;
  const flipH = 40;
  const chromeGap = 12;
  const regionTop = headerH + topGap;
  const regionH = Math.max(220, vh - regionTop - bottomGap);
  const chromeH = dockH + flipH + chromeGap + (hasControls ? 8 : 0);
  const availW = Math.max(160, vw - side * 2);
  const availH = Math.max(140, regionH - chromeH);
  const maxW = isMobile ? availW : Math.min(availW, 1040);
  const maxH = isMobile ? availH : Math.min(availH, 760);
  const safeAspect = Math.max(aspect, 0.2);

  let width = maxW;
  let height = width / safeAspect;
  if (height > maxH) {
    height = maxH;
    width = height * safeAspect;
  }

  const stackH = height + chromeH;
  const stackTop = regionTop + Math.max(0, (regionH - stackH) / 2);

  return {
    left: Math.round((vw - width) / 2),
    top: Math.round(stackTop),
    width: Math.round(width),
    height: Math.round(height),
  };
}

function computeBackRect(
  vw: number,
  vh: number,
  front: ModalRect,
  headerH: number
): ModalRect {
  const isMobile = vw < 768;
  const side = isMobile ? 12 : 32;
  const top = headerH + (isMobile ? 12 : 22);
  const bottomInset = isMobile ? 20 : 28;
  const availH = Math.max(240, vh - top - bottomInset);
  const preferred = Math.min(640, Math.max(420, Math.round(front.width * 0.86)));
  const width = Math.round(Math.min(isMobile ? vw - side * 2 : preferred, vw - side * 2));
  const height = Math.round(Math.min(availH, isMobile ? availH : 760));
  return {
    left: Math.round((vw - width) / 2),
    top: Math.round(top),
    width,
    height: Math.max(240, height),
  };
}

function buildDefaultParams(controls?: SpecimenControl[]): Record<string, number> {
  if (!controls || controls.length === 0) return {};
  const next: Record<string, number> = {};
  for (const ctrl of controls) next[ctrl.key] = ctrl.defaultValue;
  return next;
}

function formatParamValue(ctrl: SpecimenControl, value: number): string {
  const decimals = ctrl.step < 1 ? (String(ctrl.step).split(".")[1]?.length ?? 1) : 0;
  const formatted = decimals > 0 ? Number(value.toFixed(decimals)).toString() : String(Math.round(value));
  return ctrl.unit ? `${formatted}${ctrl.unit}` : formatted;
}

function renderCodeSpans(text: string, keyPrefix: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          className="rounded bg-[#5B86FF]/12 px-1.5 py-[1px] font-mono text-[12px] font-normal text-[#B7C6FF]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${idx}`}>{part}</React.Fragment>;
  });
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

function EditorialSkillReader({ markdown }: { markdown: string }) {
  const blocks: React.ReactNode[] = [];
  const lines = markdown.split("\n");
  let idx = 0;

  while (idx < lines.length) {
    const trimmed = lines[idx].trim();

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
        <div key={`code-${startIdx}`} className="my-3.5 overflow-hidden rounded-[8px] bg-black/35">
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
        <div key={idx} className="pt-1 text-[16px] font-medium tracking-[-0.01em] text-[var(--ink-primary)]">
          {trimmed.slice(2)}
        </div>
      );
      idx += 1;
      continue;
    }

    if (trimmed.startsWith("## ")) {
      blocks.push(
        <div key={idx} className="mt-6 text-[13.5px] font-medium text-[var(--ink-primary)] first:mt-0">
          {trimmed.slice(3)}
        </div>
      );
      idx += 1;
      continue;
    }

    if (trimmed.startsWith("- ")) {
      blocks.push(
        <div key={idx} className="flex gap-2.5">
          <span aria-hidden="true" className="mt-[9px] h-[3.5px] w-[3.5px] shrink-0 rounded-full bg-white/35" />
          <span className="min-w-0 flex-1">{renderInlineCode(trimmed.slice(2))}</span>
        </div>
      );
      idx += 1;
      continue;
    }

    blocks.push(<p key={idx}>{renderInlineCode(trimmed)}</p>);
    idx += 1;
  }

  return <div className="space-y-2.5 text-[13.5px] leading-[1.7] text-[var(--ink-body)]">{blocks}</div>;
}

function shellTransitionFor(kind: MotionKind, reduced: boolean): string {
  if (kind === "none") return "none";
  if (reduced || kind === "fade") return "opacity 180ms ease";
  const ms = kind === "flip" ? FLIP_MS : kind === "return" ? RETURN_MS : TRAVEL_MS;
  const ease = kind === "return" ? EASE_IN : EASE_OUT;
  return `left ${ms}ms ${ease}, top ${ms}ms ${ease}, width ${ms}ms ${ease}, height ${ms}ms ${ease}`;
}

export function SpecimenModal({
  specimen,
  sourceRect,
  getLiveOriginRect,
  locale,
  headerHeight,
  onRegisterClose,
  onRequestClose,
}: SpecimenModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const frontScaleRef = useRef<HTMLDivElement | null>(null);
  const chromeRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(1);
  const timersRef = useRef<number[]>([]);
  const closingRef = useRef(false);
  const faceRef = useRef<Face>("front");
  const getOriginRef = useRef(getLiveOriginRect);
  getOriginRef.current = getLiveOriginRect;

  const [phase, setPhase] = useState<Phase>("idle");
  const [face, setFace] = useState<Face>("front");
  const [shellRect, setShellRect] = useState<ModalRect | null>(null);
  const [frontRect, setFrontRect] = useState<ModalRect | null>(null);
  const [layout, setLayout] = useState<ModalRect | null>(null);
  const [motionKind, setMotionKind] = useState<MotionKind>("none");
  const [fadeOnly, setFadeOnly] = useState(false);
  const [chromeOn, setChromeOn] = useState(false);
  const [params, setParams] = useState<Record<string, number>>({});
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedSkill, setCopiedSkill] = useState(false);

  faceRef.current = face;
  const reducedMotion = usePrefersReducedMotion();
  const t = MESSAGES[locale];

  const controls = specimen?.controls;
  const hasControls = Boolean(controls && controls.length > 0);
  const hasPrompt = Boolean(specimen?.prompt);
  const hasSkill = Boolean(specimen?.skillMd);
  const hasBack = hasPrompt || hasSkill;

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

  const applyZoom = useCallback(() => {
    const shell = shellRef.current;
    const inner = frontScaleRef.current;
    if (!shell || !inner || !layout || layout.width <= 0) return;
    const w = shell.getBoundingClientRect().width;
    const z = w > 0 ? w / layout.width : 1;
    zoomRef.current = z;
    inner.style.zoom = String(z);
  }, [layout]);

  useLayoutEffect(() => {
    applyZoom();
    const shell = shellRef.current;
    if (!shell) return;
    const ro = new ResizeObserver(() => applyZoom());
    ro.observe(shell);
    return () => ro.disconnect();
  }, [applyZoom, shellRect !== null]);

  // Open once per specimen. Locale is intentionally not a dependency: switching
  // language must not replay the flight, remount the specimen, or reset params.
  useEffect(() => {
    if (!specimen) {
      setPhase("idle");
      setShellRect(null);
      setFrontRect(null);
      setChromeOn(false);
      closingRef.current = false;
      return;
    }

    clearTimers();
    closingRef.current = false;
    setCopiedPrompt(false);
    setCopiedSkill(false);
    setFace("front");
    setParams(buildDefaultParams(specimen.controls));

    const reduced = readReducedMotion();
    const withControls = Boolean(specimen.controls && specimen.controls.length > 0);
    const front = computeFrontRect(
      window.innerWidth,
      window.innerHeight,
      specimen.aspectRatio,
      withControls,
      headerHeight
    );
    setFrontRect(front);

    const measured = sourceRect ?? getOriginRef.current(specimen.id);
    const canTravel = Boolean(measured && measured.width > 8 && measured.height > 8 && !reduced);

    if (!canTravel || !measured) {
      const size = { left: 0, top: 0, width: front.width, height: front.height };
      setLayout(size);
      setFadeOnly(true);
      setMotionKind("fade");
      setShellRect(front);
      setChromeOn(false);
      setPhase("entering");
      const tOpen = window.setTimeout(() => {
        setPhase("open");
        setChromeOn(true);
      }, reduced ? 40 : 200);
      timersRef.current.push(tOpen);
      return () => clearTimers();
    }

    const frozen: ModalRect = {
      left: Math.round(measured.left),
      top: Math.round(measured.top),
      width: Math.max(1, Math.round(measured.width)),
      height: Math.max(1, Math.round(measured.height)),
    };
    setLayout(frozen);
    setFadeOnly(false);
    setMotionKind("none");
    setShellRect(frozen);
    setChromeOn(false);
    setPhase("entering");

    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setMotionKind("travel");
        setShellRect(front);
      });
    });

    const tOpen = window.setTimeout(() => {
      setPhase("open");
      setChromeOn(true);
    }, TRAVEL_MS + 30);
    timersRef.current.push(tOpen);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimers();
    };
    // headerHeight is read at open time only. Later header changes reposition
    // the settled card without replaying this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specimen, sourceRect, clearTimers]);

  useEffect(() => {
    if (phase !== "open" || !specimen) return;
    const apply = () => {
      const front = computeFrontRect(
        window.innerWidth,
        window.innerHeight,
        specimen.aspectRatio,
        hasControls,
        headerHeight
      );
      setFrontRect(front);
      setMotionKind("none");
      setShellRect(
        faceRef.current === "back"
          ? computeBackRect(window.innerWidth, window.innerHeight, front, headerHeight)
          : front
      );
    };
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, [phase, specimen, hasControls, headerHeight]);

  const triggerClose = useCallback(() => {
    if (!specimen || closingRef.current || phase === "idle" || phase === "closing") return;
    closingRef.current = true;
    clearTimers();
    setChromeOn(false);

    const reduced = readReducedMotion();
    const origin = getOriginRef.current(specimen.id);
    const canReturn = Boolean(origin && origin.width > 8 && !reduced && !fadeOnly);

    if (!canReturn || !origin) {
      setMotionKind("fade");
      setPhase("closing");
      const tDone = window.setTimeout(() => {
        setPhase("idle");
        onRequestClose();
      }, reduced ? 40 : 180);
      timersRef.current.push(tDone);
      return;
    }

    setFace("front");
    setMotionKind("return");
    setPhase("closing");
    const raf = requestAnimationFrame(() => {
      setShellRect({
        left: Math.round(origin.left),
        top: Math.round(origin.top),
        width: Math.max(1, Math.round(origin.width)),
        height: Math.max(1, Math.round(origin.height)),
      });
    });
    const tDone = window.setTimeout(() => {
      cancelAnimationFrame(raf);
      setPhase("idle");
      onRequestClose();
    }, RETURN_MS + 20);
    timersRef.current.push(tDone);
  }, [specimen, phase, fadeOnly, clearTimers, onRequestClose]);

  useEffect(() => {
    onRegisterClose(triggerClose);
    return () => onRegisterClose(null);
  }, [onRegisterClose, triggerClose]);

  const flipTo = useCallback(
    (next: Face) => {
      if (!specimen || !frontRect || closingRef.current || phase !== "open" || face === next) return;
      const reduced = readReducedMotion();
      setFace(next);
      setMotionKind(reduced ? "fade" : "flip");
      setShellRect(
        next === "back"
          ? computeBackRect(window.innerWidth, window.innerHeight, frontRect, headerHeight)
          : frontRect
      );
      if (next === "back" && scrollRef.current) {
        scrollRef.current.scrollTop = 0;
      }
    },
    [specimen, frontRect, phase, face, headerHeight]
  );

  useEffect(() => {
    if (phase !== "open") return;
    const root = dialogRef.current;
    if (!root) return;
    const active = document.activeElement;
    if (active instanceof Node && root.contains(active)) return;
    const header = document.querySelector("[data-site-header]");
    if (active instanceof Node && header?.contains(active)) return;
    const flip = root.querySelector<HTMLElement>("[data-testid='flip-to-back']");
    (flip ?? root).focus({ preventScroll: true });
  }, [phase, specimen?.id]);

  useEffect(() => {
    if (!specimen || phase === "idle") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        triggerClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [specimen, phase, triggerClose]);

  useEffect(() => {
    if (!specimen || phase === "idle" || phase === "closing") return;

    const inside = (x: number, y: number, el: HTMLElement | null) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };

    const inHeader = (target: EventTarget | null) => {
      const header = document.querySelector("[data-site-header]");
      return Boolean(header && target instanceof Node && header.contains(target));
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      if (inHeader(e.target)) {
        pressedOutside = false;
        return;
      }
      pressedOutside =
        !inside(e.clientX, e.clientY, shellRef.current) &&
        !inside(e.clientX, e.clientY, chromeRef.current);
    };
    const onUp = (e: PointerEvent) => {
      if (inHeader(e.target)) {
        pressedOutside = false;
        return;
      }
      const outside =
        !inside(e.clientX, e.clientY, shellRef.current) &&
        !inside(e.clientX, e.clientY, chromeRef.current);
      if (pressedOutside && outside) triggerClose();
      pressedOutside = false;
    };

    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
    };
  }, [specimen, phase, triggerClose]);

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

  if (!specimen || !shellRect || !layout) return null;

  const title = locale === "zh-CN" ? specimen.titleZh : specimen.titleEn;
  const headingId = `specimen-detail-title-${specimen.id}`;
  const settled = phase === "open";
  // Keep playing through a flip so locale changes and the back face cannot
  // restart motion. Reduced motion is the only thing that stops autoplay.
  const playing = settled && !reducedMotion;
  const showChrome = chromeOn && face === "front" && phase !== "closing";
  // fadeOnly only describes the entrance (no bench origin). A later flip still
  // resizes the card unless the user actually prefers reduced motion.
  const transition = shellTransitionFor(
    motionKind,
    reducedMotion || (fadeOnly && motionKind !== "flip")
  );

  const renderControls = () => {
    if (!hasControls || !controls) return null;
    return (
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {controls.map((ctrl) => {
          const value = params[ctrl.key] ?? ctrl.defaultValue;
          const pct = Math.max(0, Math.min(100, ((value - ctrl.min) / (ctrl.max - ctrl.min)) * 100));
          const inputId = `ctrl-${specimen.id}-${ctrl.key}`;
          return (
            <div key={ctrl.key} className="flex min-w-[148px] flex-1 flex-col justify-center gap-1.5">
              <div className="flex items-center justify-between gap-2 text-[12px] leading-none">
                <label htmlFor={inputId} className="truncate font-medium text-[var(--ink-secondary)]">
                  <MorphLabel
                    zh={ctrl.labelZh}
                    en={ctrl.labelEn}
                    lang={locale}
                    easeWidth={false}
                  />
                </label>
                <span className="shrink-0 font-mono text-[12px] text-[var(--ink-primary)] tabular-nums">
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
                  <div className="h-full rounded-full bg-[var(--ink-primary)]" style={{ width: `${pct}%` }} />
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/40 bg-[var(--ink-primary)] shadow-xs peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent-cobalt)] peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-[#141311]"
                  style={{ left: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
        <button
          type="button"
          data-testid="reset-params"
          onClick={() => setParams(buildDefaultParams(controls))}
          disabled={!isParamsModified}
          aria-label={t.resetParams}
          className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-[12.5px] font-medium ${
            isParamsModified
              ? "text-[var(--ink-primary)] hover:bg-white/[0.08]"
              : "cursor-not-allowed text-[var(--ink-muted)]"
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
          <MorphLabel
            zh={MESSAGES["zh-CN"].resetParams}
            en={MESSAGES["en-US"].resetParams}
            lang={locale}
            easeWidth={false}
          />
        </button>
      </div>
    );
  };

  const faceFrame =
    "absolute inset-0 overflow-hidden rounded-[14px] border border-[var(--hairline-card)] bg-[var(--bg-surface)] shadow-[0_28px_80px_rgba(0,0,0,0.55)]";

  return (
    <div
      ref={dialogRef}
      role="dialog"
      tabIndex={-1}
      aria-modal="false"
      aria-labelledby={headingId}
      data-testid="specimen-detail"
      data-face={face}
      data-phase={phase}
      className="fixed right-0 bottom-0 left-0 z-40 outline-none"
      style={{ top: Math.max(0, headerHeight) }}
    >
      <h1 id={headingId} className="sr-only">
        {title}
      </h1>
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[rgba(5,5,4,0.86)] backdrop-blur-[10px]"
        style={{
          opacity: phase === "closing" ? 0 : 1,
          transition: "opacity 220ms ease",
        }}
      />

      <div
        ref={shellRef}
        data-testid="detail-card"
        className="fixed z-50"
        style={{
          left: shellRect.left,
          top: shellRect.top,
          width: shellRect.width,
          height: shellRect.height,
          transition,
          opacity: fadeOnly && phase !== "open" ? 0 : 1,
          maxHeight:
            face === "back"
              ? `calc(100dvh - ${shellRect.top}px - 16px)`
              : undefined,
        }}
      >
        <div className="h-full w-full" style={{ perspective: reducedMotion ? undefined : "1400px" }}>
          <div
            className="relative h-full w-full"
            style={{
              transformStyle: reducedMotion ? undefined : "preserve-3d",
              transform: !reducedMotion && face === "back" ? "rotateY(180deg)" : "rotateY(0deg)",
              transition: reducedMotion ? undefined : `transform ${FLIP_MS}ms ${EASE_OUT}`,
            }}
          >
            <div
              className={faceFrame}
              data-testid="detail-front"
              inert={face === "back" ? true : undefined}
              style={{
                backfaceVisibility: reducedMotion ? undefined : "hidden",
                WebkitBackfaceVisibility: reducedMotion ? undefined : "hidden",
                opacity: reducedMotion && face === "back" ? 0 : 1,
                transition: reducedMotion ? "opacity 160ms ease" : undefined,
                pointerEvents: face === "front" ? "auto" : "none",
              }}
            >
              <div
                ref={frontScaleRef}
                style={{ width: layout.width, height: layout.height }}
              >
                <SpecimenPreview
                  specimen={specimen}
                  locale={locale}
                  playing={playing}
                  interactive={settled}
                  params={params}
                  resetOnPause={false}
                  pointerScaleRef={zoomRef}
                />
              </div>
            </div>

            <div
              className={faceFrame}
              data-testid="detail-back"
              inert={face === "front" ? true : undefined}
              style={{
                transform: reducedMotion ? undefined : "rotateY(180deg)",
                backfaceVisibility: reducedMotion ? undefined : "hidden",
                WebkitBackfaceVisibility: reducedMotion ? undefined : "hidden",
                opacity: reducedMotion && face === "front" ? 0 : 1,
                transition: reducedMotion ? "opacity 160ms ease" : undefined,
                pointerEvents: face === "back" ? "auto" : "none",
              }}
            >
              <div className="flex h-full flex-col bg-[var(--bg-surface)] text-[var(--ink-primary)]">
                <header className="flex shrink-0 items-start justify-between gap-4 px-6 pt-5 pb-2 md:px-7 md:pt-6">
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] tracking-[0.14em] text-[var(--ink-muted)]">
                      {specimen.id}
                    </div>
                    <h2 className="mt-1.5 text-[18px] leading-[1.3] font-medium tracking-[-0.02em] md:text-[22px]">
                      <MorphLabel
                        zh={specimen.titleZh}
                        en={specimen.titleEn}
                        lang={locale}
                        easeWidth={false}
                      />
                    </h2>
                  </div>
                  <button
                    type="button"
                    data-testid="flip-to-front"
                    onClick={() => flipTo("front")}
                    className={`mt-0.5 ${QUIET_FLIP_BUTTON}`}
                  >
                    <MorphLabel
                      zh={MESSAGES["zh-CN"].flipBack}
                      en={MESSAGES["en-US"].flipBack}
                      lang={locale}
                      easeWidth={false}
                    />
                  </button>
                </header>

                <div className="relative min-h-0 flex-1">
                  <div
                    ref={scrollRef}
                    className="overlay-scroll-native h-full overflow-y-auto overscroll-contain px-6 pb-12 md:px-7"
                  >
                    {hasPrompt && specimen.prompt ? (
                      <section aria-label="Prompt" data-testid="detail-prompt" className="pb-8">
                        <div className="sticky top-0 z-10 -mx-6 flex items-center justify-between bg-[var(--bg-surface)] px-6 pt-3 pb-2 before:pointer-events-none before:absolute before:inset-x-0 before:-top-4 before:h-4 before:bg-[var(--bg-surface)] before:content-[''] md:-mx-7 md:px-7">
                          <span className="font-mono text-[11px] tracking-[0.08em] text-[var(--ink-muted)]">
                            PROMPT
                          </span>
                          <button
                            type="button"
                            data-testid="copy-prompt-btn"
                            onClick={() =>
                              copyText(specimen.prompt!, () => {
                                setCopiedPrompt(true);
                                window.setTimeout(() => setCopiedPrompt(false), 1600);
                              })
                            }
                            className="rounded px-1.5 py-1 text-[12.5px] font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
                          >
                            {copiedPrompt ? t.copied : t.copy}
                          </button>
                        </div>
                        <p className="pt-1 text-[13.5px] leading-[1.7] whitespace-pre-line text-[var(--ink-body)] select-text">
                          {specimen.prompt}
                        </p>
                      </section>
                    ) : null}

                    {hasSkill && specimen.skillMd ? (
                      <section aria-label="SKILL.md" data-testid="detail-skill" className="pb-6">
                        <div className="sticky top-0 z-10 -mx-6 flex items-center justify-between bg-[var(--bg-surface)] px-6 pt-3 pb-2 before:pointer-events-none before:absolute before:inset-x-0 before:-top-4 before:h-4 before:bg-[var(--bg-surface)] before:content-[''] md:-mx-7 md:px-7">
                          <span className="font-mono text-[11px] tracking-[0.08em] text-[var(--ink-muted)]">
                            SKILL.md
                          </span>
                          <button
                            type="button"
                            data-testid="copy-skill-btn"
                            onClick={() =>
                              copyText(specimen.skillMd!, () => {
                                setCopiedSkill(true);
                                window.setTimeout(() => setCopiedSkill(false), 1600);
                              })
                            }
                            className="rounded px-1.5 py-1 text-[12.5px] font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
                          >
                            {copiedSkill ? t.copied : t.copy}
                          </button>
                        </div>
                        <div className="pt-1 select-text">
                          <EditorialSkillReader markdown={specimen.skillMd} />
                        </div>
                      </section>
                    ) : null}
                  </div>
                  <OverlayScrollbar scrollRef={scrollRef} insetY={6} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {frontRect ? (
        <div
          ref={chromeRef}
          data-testid="detail-front-chrome"
          inert={showChrome ? undefined : true}
          className="fixed z-50 flex flex-col items-center gap-2.5"
          style={{
            left: frontRect.left,
            top: frontRect.top + frontRect.height + 12,
            width: frontRect.width,
            opacity: showChrome ? 1 : 0,
            pointerEvents: showChrome ? "auto" : "none",
            transition: "opacity 180ms ease",
          }}
        >
          {hasControls ? (
            <div
              data-testid="detail-params"
              className="w-full rounded-[14px] border border-white/[0.1] bg-[#141311]/95 px-4 py-3 shadow-[0_16px_40px_rgba(0,0,0,0.45)] backdrop-blur-md md:px-5"
            >
              {renderControls()}
            </div>
          ) : null}
          {hasBack ? (
            <button
              type="button"
              data-testid="flip-to-back"
              onClick={() => flipTo("back")}
              className={QUIET_FLIP_BUTTON}
            >
              {t.flipToDocs}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
